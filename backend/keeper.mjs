// The keeper for a real chain (Unichain Sepolia). There is no time warp there, so the market's own clock runs in real
// time with the deploy's short dayLength, and the keeper follows it:
//   - settles each day as soon as it ends (which also opens the next day and pays LPs through donate());
//   - moves the price along the chosen real path, holding each quarter-hour at its midpoint (as driver.mjs does);
//   - each hour, tops up fees with a round trip so fee yield follows the path;
//   - until 18:00, places crowd bets from the six named bot wallets, reading the day like the page does.
// It finds its place in the week from the chain, so it can be stopped and restarted at any time.
// Usage: node keeper.mjs [pump|close|calm]   (keys in backend/.env: KEEPER_KEY, BOT_KEYS, RPC_URL; see .env.example)
// service.mjs runs this in-process and serves /config, /status and /faucet.
import fs from 'node:fs';
import {
  createPublicClient, createWalletClient, http, fallback, keccak256, encodeAbiParameters, encodeFunctionData, toHex, defineChain, formatEther, parseEther,
} from 'viem';
import { privateKeyToAccount } from 'viem/accounts';

export const ROOT = new URL('..', import.meta.url).pathname;
try { process.loadEnvFile(new URL('.env', import.meta.url).pathname); } catch { /* no .env: use the environment */ }

export const NAMES = ['team', 'kai.eth', 'mira', 'degenjoe', 'lena.base', 'tomo', 'nadia.eth'];
// FORK=<rpc url> runs everything against a local anvil fork of Unichain Sepolia (backend/fork.sh) instead of the real chain
const FORK = process.env.FORK;
export const NETWORK = FORK
  ? { name: 'Unichain Sepolia (local fork)', chainId: Number(process.env.FORK_CHAIN_ID || 31337), publicRpc: FORK, explorer: null,
      deployments: ROOT + 'contracts/deployments/unichain-sepolia.fork.json', fork: true }
  : { name: 'Unichain Sepolia', chainId: 1301, publicRpc: 'https://sepolia.unichain.org', explorer: 'https://unichain-sepolia.blockscout.com',
      deployments: ROOT + 'contracts/deployments/unichain-sepolia.json', fork: false };
export const chain = defineChain({
  id: NETWORK.chainId, name: NETWORK.name, nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
  rpcUrls: { default: { http: [NETWORK.publicRpc] } }, blockExplorers: { default: { name: 'Blockscout', url: NETWORK.explorer } },
});
const abi = (n) => JSON.parse(fs.readFileSync(`${ROOT}contracts/abi/${n}.json`));
export const ABI = { HOOK: abi('HoldOrBreakHook'), MARKET: abi('HoldOrBreakMarket'), SWAP: abi('PoolSwapTest'), ERC20: abi('FaucetToken') };
const { HOOK, MARKET, SWAP, ERC20 } = ABI;
const TEAM_DAY_USD = 5000; // the deploy's sponsorship per day (DeployUnichain.s.sol TEAM_DAY)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const isRevert = (e) => !!e?.walk?.((x) => /Revert|ExecutionReverted/.test(x?.name || ''));
const why = (e) => (e?.call ? `${e.call}: ` : '') + ((e?.walk?.((x) => x?.data?.errorName)?.data?.errorName) || e?.shortMessage || e?.message || String(e));

export function clients(rpc = process.env.RPC_URL || NETWORK.publicRpc) {
  const transport = fallback([http(rpc, { retryCount: 3, timeout: 20_000 }), ...(rpc === NETWORK.publicRpc ? [] : [http(NETWORK.publicRpc)])]);
  return { pub: createPublicClient({ chain, transport, pollingInterval: 250 }), wallet: createWalletClient({ chain, transport }) };
}

/// One queue per account: each tx gets the next nonce, gas from the chain's estimate (+30%), chain fees, and waits for its
/// receipt. Transport errors and dropped txs are retried with a nonce read back from the chain; a revert is not retried.
/// The public RPC is slow (~1 s a call), so the keeper's repeated calls reuse the highest estimate seen for the same
/// contract and function (re-estimated if one runs out of gas); `estimate: true` estimates every time, which also
/// catches a revert (Paused, OverBreakCap, BetsClosed) before anything is sent.
export function makeSender({ pub, wallet, onTx = () => {} }) {
  const queues = new Map(), gasCache = new Map();
  let fees = null, feesAt = 0;
  async function feeData() {
    if (!fees || Date.now() - feesAt > 30_000) { fees = await pub.estimateFeesPerGas(); feesAt = Date.now(); }
    return { maxFeePerGas: fees.maxFeePerGas * 2n, maxPriorityFeePerGas: fees.maxPriorityFeePerGas };
  }
  return function send(account, to, abiX, functionName, args = [], { value, estimate = false, noWait = false } = {}) {
    let q = queues.get(account.address);
    if (!q) queues.set(account.address, (q = { tail: Promise.resolve(), nonce: null }));
    const what = functionName || 'transfer';
    const run = async () => {
      for (let attempt = 0; ; attempt++) {
        try {
          if (q.nonce === null) q.nonce = await pub.getTransactionCount({ address: account.address, blockTag: 'pending' });
          const data = abiX ? encodeFunctionData({ abi: abiX, functionName, args }) : undefined;
          const gk = `${to.toLowerCase()}:${what}`;
          let gas = estimate ? null : gasCache.get(gk);
          const cached = !!gas;
          if (!gas) {
            gas = ((await pub.estimateGas({ account, to, data, value })) * 13n) / 10n + 20_000n;
            if (!estimate || gas > (gasCache.get(gk) || 0n)) gasCache.set(gk, gas > (gasCache.get(gk) || 0n) ? gas : gasCache.get(gk));
          }
          const hash = await wallet.sendTransaction({ account, chain, to, data, value, gas, nonce: q.nonce, ...(await feeData()) });
          q.nonce++;
          // noWait: hand back at once so the queue sends the next tx into the same block (the fee round trip's two legs);
          // the caller awaits `mined`
          if (noWait) return { transactionHash: hash, mined: pub.waitForTransactionReceipt({ hash, timeout: 60_000 }).then((rc) => { if (rc.status === 'success') onTx({ hash, what, from: account.address }); return rc; }) };
          const rc = await pub.waitForTransactionReceipt({ hash, timeout: 60_000 });
          if (rc.status !== 'success') {
            // a reused limit can be short when this call does more work (a swap that opens a new day): the hook then runs out
            // of gas inside the PoolManager (HookCallFailed) without the tx using it all, so any revert on a reused limit
            // is retried once with a fresh estimate, which throws if it is a real revert
            if (cached && attempt < 3) { gasCache.delete(gk); continue; }
            throw Object.assign(new Error(`${what} reverted ${hash}`), { reverted: true });
          }
          onTx({ hash, what, from: account.address });
          return rc;
        } catch (e) {
          if (e.reverted || isRevert(e) || attempt >= 3) { e.call = what; throw e; }
          q.nonce = null; // re-read: the tx may have landed, been dropped, or the nonce was taken
          await sleep(1000 * (attempt + 1));
        }
      }
    };
    const p = q.tail.then(run, run);
    q.tail = p.catch(() => {});
    return p;
  };
}

/** The deployments JSON, and the launches in it: { pump: {...}, close: {...}, calm: {...} } (one entry for an older deploy). */
export function readDeployments() {
  const all = JSON.parse(fs.readFileSync(NETWORK.deployments));
  const launches = all.launches || { pump: { ticker: 'PANGEA', launch: all.launch, poolId: all.poolId, currency0: all.currency0, currency1: all.currency1, launchIsCurrency0: all.launchIsCurrency0, start: all.start } };
  return { all, launches };
}
/** One launch's view of the deployments: the shared contracts plus that launch's token and pool (the same fields as before). */
export function launchDeployment(which) {
  const { all, launches } = readDeployments();
  if (!launches[which]) throw new Error(`no launch "${which}" in ${NETWORK.deployments}; it has ${Object.keys(launches).join(', ')}`);
  const { ticker, ...l } = launches[which];
  const { launches: _, ...shared } = all;
  return { ...shared, ...l };
}

/// One keeper per launch. Several keepers can share one set of clients and one sender (pass `shared`), so the keeper
/// and bot wallets keep a single nonce queue each across all the launches.
export async function createKeeper({ which = process.env.KEEPER_PATH || 'pump', shared = null, log: baseLog = (l) => console.log(`${new Date().toISOString().slice(11, 19)} ${l}`) } = {}) {
  if (!process.env.KEEPER_KEY) throw new Error('KEEPER_KEY is not set (backend/.env)');
  const dep = launchDeployment(which);
  const path = JSON.parse(fs.readFileSync(ROOT + 'design/launch-paths.json'))[which];
  if (!path) throw new Error(`no path "${which}"; use pump, close or calm`);
  const READ = JSON.parse(fs.readFileSync(ROOT + 'backtest/read_table.json'));
  const { pub, wallet } = shared || clients();
  if ((await pub.getChainId()) !== NETWORK.chainId) throw new Error(`RPC_URL is not ${NETWORK.name} (chain ${NETWORK.chainId})`);
  const log = (l) => baseLog(`[${path.ticker}] ${l}`);

  const status = { network: NETWORK.name, chainId: NETWORK.chainId, which, ticker: path.ticker, poolId: dep.poolId, start: dep.start, dayLength: dep.dayLength,
    day: 0, hour: 0, step: -1, done: false, bets: 0, paused: 0, settled: [], lastSettle: null, lastTx: null, errors: 0, lastError: null, lastLoop: 0, keeperEth: null };
  const baseSend = shared?.send || makeSender({ pub, wallet });
  const send = async (account, to, abiX, fn, ...rest) => {
    const rc = await baseSend(account, to, abiX, fn, ...rest);
    status.lastTx = { hash: rc.transactionHash, what: fn || 'transfer', from: account.address, at: Date.now() };
    return rc;
  };
  const fail = (what, e) => { status.errors++; status.lastError = { what, error: why(e), at: Date.now() }; log(`! ${what}: ${why(e)}`); };

  const keeper = privateKeyToAccount(process.env.KEEPER_KEY);
  const bots = (process.env.BOT_KEYS || '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 6)
    .map((k, i) => ({ name: NAMES[i + 1], account: privateKeyToAccount(k) }));
  if (bots.length < 6) log(`only ${bots.length} BOT_KEYS: the crowd will be smaller`);

  const key = { currency0: dep.currency0, currency1: dep.currency1, fee: 3000, tickSpacing: 60, hooks: dep.hook };
  const pid = dep.poolId, usdcIs0 = !dep.launchIsCurrency0, sign = dep.launchIsCurrency0 ? 1 : -1, LN = Math.log(1.0001);
  const DAY = Number(dep.dayLength), HOUR = DAY / 24, QTR = HOUR / 4, DAYS = 7;
  const USDC = (x) => BigInt(Math.round(x * 1e6));
  const read = (address, abiX, functionName, args = []) => pub.readContract({ address, abi: abiX, functionName, args });
  const sqrtAtTick = (t) => BigInt(Math.floor(Math.sqrt(Math.pow(1.0001, t)) * 2 ** 96));
  const MIN_SQRT = 4295128740n, MAX_SQRT = 1461446703485210103287273052203988822378723970341n;
  const TS = { takeClaims: false, settleUsingBurn: false };
  let seed = path.seed >>> 0;
  const R = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

  const clock = await read(dep.hook, HOOK, 'clocks', [pid]);
  const start = Number(clock[0]);
  const day0 = await read(dep.hook, HOOK, 'getDay', [pid, 0]);
  const tick0 = Number(day0.openTick), sqrt0 = day0.openSqrtPriceX96;
  const owner = await read(dep.usdc, ERC20, 'owner');
  if (owner.toLowerCase() !== keeper.address.toLowerCase()) log('warning: KEEPER_KEY is not the token owner, so bot top-ups are capped at the faucet amount');

  const Q96 = 2 ** 96, Q128 = 2n ** 128n;
  const stateSlot = BigInt(keccak256(encodeAbiParameters([{ type: 'bytes32' }, { type: 'uint256' }], [pid, 6n])));
  const slotAt = async (off) => BigInt(await pub.getStorageAt({ address: dep.poolManager, slot: toHex(stateSlot + off, { size: 32 }) }));
  const spot = () => read(dep.hook, HOOK, 'spot', [pid]);
  async function poolState() {
    const [[sqrtX96], fg0, fg1, l] = await Promise.all([spot(), slotAt(1n), slotAt(2n), slotAt(3n)]);
    return { fg0, fg1, sp: Number(sqrtX96) / Q96, liq: l & ((1n << 128n) - 1n) };
  }
  const yieldOf = (a, b, sp) => ((Number(b.fg0 - a.fg0) / Number(Q128)) * sp + Number(b.fg1 - a.fg1) / Number(Q128) / sp) / 2;
  const poolUSDC = (st) => (usdcIs0 ? (2 * Number(st.liq)) / st.sp : 2 * Number(st.liq) * st.sp);

  // the real path (as driver.mjs): price interpolated between hourly closes, fees follow hourly volume
  const r0 = path.closes[0], cum = [];
  { let s = 0; for (const v of path.vols) cum.push((s += v)); }
  const ratioAt = (t) => { t = Math.max(0, Math.min(168, t)); const i = Math.min(Math.floor(t), path.closes.length - 1), j = Math.min(i + 1, path.closes.length - 1), u = t - Math.floor(t); return (path.closes[i] * (1 - u) + path.closes[j] * u) / r0; };
  const feeAt = (t) => (path.fTotal * cum[Math.max(0, Math.min(Math.floor(t), cum.length - 1))]) / cum[cum.length - 1];
  const targetTick = (k) => Math.round(tick0 + (sign * Math.log(ratioAt(Math.floor(k / 4) + ((k % 4) + 0.5) / 4))) / LN);

  // the Read, as on the page (same as driver.mjs)
  function readAt({ d, hod, tick, open, hw, ticksToday, yBroke }) {
    const w = Math.min(2, Math.floor(hod / 6));
    const dt = Math.abs(tick - open);
    if (dt > hw) { const [b, n] = READ[`${w}|out`]; return { p: (b + 0.5) / (n + 1), out: true }; }
    let sw = 0; for (let k = 1; k < ticksToday.length; k++) sw += Math.abs(ticksToday[k] - ticksToday[k - 1]);
    const awake = dt / hw >= 0.5 || sw / (2 * hw) >= 0.25;
    const y = d === 0 ? 'launch' : yBroke ? 'broke' : 'held';
    let [b, n] = READ[`${w}|${y}|${+awake}`];
    if (n < 8) { b = 0; n = 0; for (const yy of ['launch', 'broke', 'held']) { const c = READ[`${w}|${yy}|${+awake}`]; b += c[0]; n += c[1]; } }
    return { p: (b + 0.5) / (n + 1), awake };
  }

  // the public RPC is load-balanced: a read can come from a node a block behind and pick the wrong direction
  // (PriceLimitAlreadyExceeded), so re-read and try again
  async function moveTo(target) {
    const lim = sqrtAtTick(target);
    for (let attempt = 0; ; attempt++) {
      const [cur] = await spot();
      if (lim === cur) return;
      try {
        return await send(keeper, dep.swapRouter, SWAP, 'swap', [key, { zeroForOne: lim < cur, amountSpecified: -(10n ** 30n), sqrtPriceLimitX96: lim }, TS, '0x']);
      } catch (e) {
        if (!(e.reverted || isRevert(e)) || attempt >= 2) throw e;
        await sleep(1000);
      }
    }
  }
  async function roundTrip(a) {
    if (a < 1_000_000n) return;
    // both legs go out back to back so they land in one block: the price never shows the displaced middle (on a 1 s chain,
    // waiting for the first receipt left it off-path for a block, which the page drew as a spike and could pause bets)
    const out = await send(keeper, dep.swapRouter, SWAP, 'swap', [key, { zeroForOne: usdcIs0, amountSpecified: -a, sqrtPriceLimitX96: usdcIs0 ? MIN_SQRT : MAX_SQRT }, TS, '0x'], { noWait: true });
    const back = await send(keeper, dep.swapRouter, SWAP, 'swap', [key, { zeroForOne: !usdcIs0, amountSpecified: a, sqrtPriceLimitX96: !usdcIs0 ? MIN_SQRT : MAX_SQRT }, TS, '0x'], { noWait: true });
    const [r1, r2] = await Promise.all([out.mined, back.mined]);
    if (r1.status !== 'success' || r2.status !== 'success') throw Object.assign(new Error(`round trip reverted ${r1.transactionHash} ${r2.transactionHash}`), { reverted: true });
  }

  // give each bot gas, USDC and the market approval (idempotent: only what is missing)
  async function fundBots() {
    const MAX = 2n ** 256n - 1n;
    await Promise.all(bots.map(async (b) => {
      const a = b.account.address;
      if ((await pub.getBalance({ address: a })) < parseEther('0.0005')) await send(keeper, a, null, null, [], { value: parseEther('0.002') });
      if ((await read(dep.usdc, ERC20, 'balanceOf', [a])) < USDC(5_000)) await send(keeper, dep.usdc, ERC20, 'mint', [a, USDC(owner.toLowerCase() === keeper.address.toLowerCase() ? 50_000 : 1_000)]);
      if ((await read(dep.usdc, ERC20, 'allowance', [a, dep.market])) < USDC(1e9)) await send(b.account, dep.usdc, ERC20, 'approve', [dep.market, MAX]);
    }));
  }

  // where the week is, from the chain: the latest block's time (the contracts' clock)
  const chainNow = async () => Number((await pub.getBlock({ blockTag: 'latest' })).timestamp);
  const round = async (d) => { const r = await read(dep.market, MARKET, 'rounds', [pid, d]); return { hold: r[0], brk: r[1], toLPs: r[3], avgTick: Number(r[4]), settled: r[5], broke: r[6] }; };
  const settledSet = new Set();
  let ticksToday = [], todayFor = -1, yBroke = false, dayOpen = null, donated = 0, claimedAll = false;

  async function settleEnded(now) {
    const ended = Math.min(DAYS, Math.floor((now - start) / DAY));
    for (let d = 0; d < ended; d++) {
      if (settledSet.has(d)) continue;
      let r = await round(d);
      if (!r.settled) {
        try {
          const rc = await send(keeper, dep.market, MARKET, 'settle', [pid, d]);
          // the load-balanced RPC may answer from a node without the settle block yet: wait until it shows settled
          for (let i = 0; i < 10 && !(r = await round(d).catch(() => r)).settled; i++) await sleep(500);
          status.lastSettle = { day: d, tx: rc.transactionHash, at: Date.now() };
        } catch (e) { fail(`settle D${d + 1}`, e); return; }
        const day = await read(dep.hook, HOOK, 'getDay', [pid, d]);
        log(`D${d + 1} settled: ${r.broke ? 'BROKE' : 'held'}  fees ${(Number(day.feeYield) / 1e16).toFixed(1)}%  Hold $${Number(r.hold) / 1e6}  Break $${Number(r.brk) / 1e6}  → LPs $${(Number(r.toLPs) / 1e6).toFixed(0)}`);
      }
      settledSet.add(d);
      status.settled[d] = { broke: r.broke, avgTick: r.avgTick, hold: String(r.hold), brk: String(r.brk), toLPs: String(r.toLPs) };
    }
  }

  // the day's context for fee top-ups and the Read (rebuilt from the chain after a restart)
  async function enterDay(d) {
    if (todayFor === d) return;
    const day = await read(dep.hook, HOOK, 'getDay', [pid, d]);
    if (!day.opened) await send(keeper, dep.hook, HOOK, 'checkpoint', [key]);
    const dd = day.opened ? day : await read(dep.hook, HOOK, 'getDay', [pid, d]);
    dayOpen = { fg0: dd.feeGrowth0X128, fg1: dd.feeGrowth1X128, openTick: Number(dd.openTick), hw: Number(dd.halfWidth) };
    if (d > 0) {
      const prev = await round(d - 1);
      yBroke = prev.broke;
      donated = Number(prev.toLPs) / poolUSDC(await poolState()); // a donation of A USDC adds A / poolUSDC to the yield
    } else { yBroke = false; donated = 0; }
    ticksToday = [Number((await spot())[1])];
    todayFor = d;
  }

  async function doStep(k) {
    const h = Math.floor(k / 4), q = k % 4, d = Math.floor(h / 24), hod = h % 24;
    await enterDay(d);
    await moveTo(targetTick(k));
    if (q === 3) {
      const s = await poolState();
      const organic = yieldOf(dayOpen, s, s.sp) - donated;
      const want = feeAt(h + 1) - feeAt(d * 24);
      if (want > organic) await roundTrip(BigInt(Math.floor(((want - organic) * poolUSDC(s)) / 0.006)));
    }
    if (q === 0) {
      const tick = Number((await spot())[1]);
      ticksToday.push(tick);
      if (hod < 18) crowd(d, hod, tick).catch((e) => fail('crowd', e)); // bots sign from their own queues: don't hold up the clock
    }
  }

  async function crowd(d, hod, tick) {
    const rd = readAt({ d, hod, tick, open: dayOpen.openTick, hw: dayOpen.hw, ticksToday, yBroke });
    if (rd.out) { status.paused++; return; }
    const tries = rd.awake ? 3 : 1, picks = [];
    for (let k = 0; k < tries; k++) {
      if (R() > (rd.awake ? 0.75 : 0.35)) continue;
      picks.push({ b: bots[Math.floor(R() * bots.length)], amt: Math.round(Math.exp(3 + R() * 3.4) / 10) * 10 + 10, r: R() });
    }
    if (!picks.length || !bots.length) return;
    const [H, B] = await read(dep.market, MARKET, 'rounds', [pid, d]);
    await Promise.all(picks.map(async ({ b, amt, r }) => {
      const a = Number(USDC(amt)), qB = 1 + (0.7 * Number(H)) / (Number(B) + a), qH = 1 + (0.7 * Number(B)) / (Number(H) + a);
      const side = r < (qB * rd.p > qH * (1 - rd.p) ? 0.8 : 0.2) ? 1 : 0;
      try {
        await send(b.account, dep.market, MARKET, 'bet', [pid, side, USDC(amt)], { estimate: true });
        status.bets++;
        log(`  ${b.name} bet $${amt} on ${side ? 'Break' : 'Hold'} (D${d + 1} ${String(hod).padStart(2, '0')}:00)`);
      } catch (e) { if (!e.reverted && !isRevert(e)) fail(`bet ${b.name}`, e); /* a revert is the market's rule: over the cap, paused or closed */ }
    }));
  }

  async function claimAll() {
    for (const who of [{ name: 'team', account: keeper }, ...bots]) {
      for (let d = 0; d < DAYS; d++) {
        try {
          if ((await read(dep.market, MARKET, 'claimable', [pid, d, who.account.address])) > 0n && !(await read(dep.market, MARKET, 'claimed', [pid, d, who.account.address])))
            await send(who.account, dep.market, MARKET, 'claim', [pid, d]);
        } catch (e) { fail(`claim ${who.name} D${d + 1}`, e); }
      }
    }
    log('Week over: everyone has claimed.');
  }

  let running = false, ethAt = 0;
  async function run() {
    running = true;
    log(`Keeper on ${NETWORK.name}: ${path.ticker} (${which}), pool ${pid.slice(0, 10)}…, day ${DAY} s, week start ${new Date(start * 1000).toISOString()}`);
    try { await fundBots(); } catch (e) { fail('fund bots', e); }
    while (running) {
      try {
        const now = await chainNow();
        status.lastLoop = Date.now();
        status.hour = Math.max(0, (now - start) / HOUR);
        status.day = Math.min(DAYS, Math.floor((now - start) / DAY));
        await settleEnded(now);
        if (status.day >= DAYS) {
          if (settledSet.size === DAYS) {
            if (!claimedAll) { await claimAll(); claimedAll = true; }
            status.done = true;
            break;
          }
        } else {
          const k = Math.floor((now - start) / QTR);
          if (k > status.step) {
            if (status.step >= 0 && k > status.step + 1) log(`behind by ${k - status.step - 1} quarter-hours: jumping to the current one`);
            await doStep(k);
            status.step = k;
            status.lastLoop = Date.now();
          }
        }
      } catch (e) { fail('step', e); await sleep(2000); }
      if (Date.now() - ethAt > 15_000) { ethAt = Date.now(); status.keeperEth = formatEther(await pub.getBalance({ address: keeper.address }).catch(() => 0n)); }
      await sleep(500);
    }
    running = false;
  }

  // one line of the home page: where this launch is today, from the chain (the same Read the page and the bots use)
  async function summary() {
    const now = await chainNow(), t = Math.max(0, (now - start) / HOUR), d = Math.min(DAYS, Math.floor((now - start) / DAY)), hod = t - d * 24;
    const lpsPaid = status.settled.reduce((a, x) => a + (x ? Number(x.toLPs) / 1e6 : 0), 0);
    const results = status.settled.map((x) => (x ? (x.broke ? 'broke' : 'held') : null));
    const [[sq, tk]] = await Promise.all([spot()]);
    const P = (Number(sq) / Q96) ** 2, priceUSD = usdcIs0 ? 1e12 / P : P * 1e12, tick = Number(tk);
    const base = { which, ticker: path.ticker, poolId: pid, day: d, hod, lpsPaid, results, priceUSD };
    if (d >= DAYS) return { ...base, phase: 'over', weekMove: Math.pow(1.0001, sign * (tick - tick0)) };
    const [day, r] = await Promise.all([read(dep.hook, HOOK, 'getDay', [pid, d]), round(d)]);
    const open = Number(day.openTick), hw = Number(day.halfWidth), inside = Math.abs(tick - open) <= hw;
    const sponsorsIn = r.hold === 0n && r.brk === 0n ? TEAM_DAY_USD : 0; // the sponsor's Hold goes in with the day's first bet
    const H = Number(r.hold) / 1e6 + sponsorsIn, B = Number(r.brk) / 1e6;
    const phase = hod >= 18 ? 'closed' : inside ? 'open' : 'paused';
    const rd = hod < 18 ? readAt({ d, hod: Math.floor(hod), tick, open, hw, ticksToday: todayFor === d ? [...ticksToday, tick] : [tick], yBroke: d > 0 && status.settled[d - 1]?.broke }) : null;
    return { ...base, phase, move: Math.pow(1.0001, sign * (tick - open)), inside, chance: rd ? rd.p : null, hold: H, brk: B,
      payHold: 1 + (0.7 * B) / (H + 10), payBreak: 1 + (0.7 * H) / (B + 10), closesInHours: Math.max(0, 18 - hod), settlesInHours: Math.max(0, 24 - hod) };
  }

  const health = () => {
    const quiet = Date.now() - status.lastLoop;
    return { ...status, healthy: (status.done || quiet < 30_000) && Number(status.keeperEth ?? 1) > 0.003 && !(status.lastError && Date.now() - status.lastError.at < 60_000) };
  };

  return {
    run, stop: () => { running = false; }, status: health, summary, dep, path, pid, start, HOUR, tick0, sign, sqrt0, usdcIs0, which, keeper, send: baseSend, pub,
    stateSlot: toHex(stateSlot, { size: 32 }),
    names: Object.fromEntries([[keeper.address.toLowerCase(), 'team'], ...bots.map((b) => [b.account.address.toLowerCase(), b.name])]),
  };
}

/** A keeper for every launch in the deployments (or just `only`), sharing one set of clients and nonce queues. */
export async function createKeepers({ only = null, log } = {}) {
  const ORDER = ['pump', 'close', 'calm'], all = Object.keys(readDeployments().launches); // forge writes them sorted by name
  const names = only ? [only] : [...ORDER.filter((w) => all.includes(w)), ...all.filter((w) => !ORDER.includes(w))];
  const c = clients(), shared = { ...c, send: makeSender(c) };
  const ks = [];
  for (const which of names) ks.push(await createKeeper({ which, shared, ...(log ? { log } : {}) }));
  return ks;
}

// run on its own: node keeper.mjs [pump|close|calm]   (no argument: every launch in the deployments)
if (import.meta.url === `file://${process.argv[1]}`) {
  const ks = await createKeepers({ only: process.argv[2] || process.env.KEEPER_PATH || null });
  process.on('SIGINT', () => { ks.forEach((k) => k.stop()); process.exit(0); });
  setInterval(() => { for (const k of ks) { const s = k.status(); console.log(`  [status ${s.ticker}] day ${s.day + 1} hour ${s.hour.toFixed(1)} step ${s.step} bets ${s.bets} errors ${s.errors} eth ${s.keeperEth} ${s.healthy ? 'healthy' : 'UNHEALTHY'}`); } }, 60_000).unref();
  await Promise.all(ks.map((k) => k.run()));
  process.exit(0);
}
