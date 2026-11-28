// The demo driver: replays a real launch week through the real contracts on a local chain, 15 minutes at a time.
// Each step moves the pool to the real price (the midpoint of that quarter-hour on the real path). Each hour it
// trades enough volume to earn that hour's real fee yield. Scripted bettors read the day (same Read as the page)
// and bet on value. Each day settles when it ends; the market pays LPs through donate().
// Used by replay.mjs (full speed, prints the week) and serve.mjs (paced by the page's play/pause/speed).
import fs from 'node:fs';
import { createPublicClient, createWalletClient, http, keccak256, encodeAbiParameters, toHex } from 'viem';
import { foundry } from 'viem/chains';

export const ROOT = new URL('..', import.meta.url).pathname;
const abi = (n) => JSON.parse(fs.readFileSync(`${ROOT}contracts/out/${n}.sol/${n}.json`)).abi;
const HOOK = abi('HoldOrBreakHook'), MARKET = abi('HoldOrBreakMarket'), SWAP = abi('PoolSwapTest'), ERC20 = abi('MockERC20');

// anvil's unlocked dev accounts: 0 is the deployer, keeper and team (sponsor); 1-6 are scripted bettors; 7 is "you" on the page
export const NAMES = ['team', 'kai.eth', 'mira', 'degenjoe', 'lena.base', 'tomo', 'nadia.eth'];
export const YOU_INDEX = 7;

export async function createDriver({ rpc = 'http://127.0.0.1:8545', which = 'pump', log = () => {} } = {}) {
  const dep = JSON.parse(fs.readFileSync(ROOT + 'contracts/deployments/local.json'));
  const path = JSON.parse(fs.readFileSync(ROOT + 'design/launch-paths.json'))[which];
  if (!path) throw new Error(`no path "${which}"; use pump, close or calm`);
  const READ = JSON.parse(fs.readFileSync(ROOT + 'backtest/read_table.json'));
  const pub = createPublicClient({ chain: foundry, transport: http(rpc), pollingInterval: 20 });
  const wallet = createWalletClient({ chain: foundry, transport: http(rpc) });
  const addrs = await pub.request({ method: 'eth_accounts', params: [] });
  const keeper = addrs[0];
  const bettors = [1, 2, 3, 4, 5, 6].map((i) => ({ i, name: NAMES[i], address: addrs[i] }));

  const key = { currency0: dep.currency0, currency1: dep.currency1, fee: 3000, tickSpacing: 60, hooks: dep.hook };
  const pid = dep.poolId;
  const usdcIs0 = !dep.launchIsCurrency0;
  const sign = dep.launchIsCurrency0 ? 1 : -1; // pool ticks move with the launch price only when it is token0
  const LN = Math.log(1.0001);
  const DAY = Number(dep.dayLength), HOUR = DAY / 24, QTR = HOUR / 4;
  const USDC = (x) => BigInt(Math.round(x * 1e6));
  const fmt$ = (raw) => '$' + Math.round(Number(raw) / 1e6).toLocaleString('en-US');
  const pctT = (dt) => { const p = (Math.pow(1.0001, dt * sign) - 1) * 100; return (p >= 0 ? '+' : '−') + Math.abs(p).toFixed(Math.abs(p) < 10 ? 1 : 0) + '%'; };
  let seed = path.seed >>> 0;
  const R = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

  // anvil mines each transaction as it arrives, so the receipt exists as soon as the send returns
  async function send(from, address, abiX, functionName, args) {
    const hash = await wallet.writeContract({ account: from, address, abi: abiX, functionName, args, gas: 5_000_000n, chain: foundry });
    let rc = await pub.getTransactionReceipt({ hash }).catch(() => null);
    if (!rc) rc = await pub.waitForTransactionReceipt({ hash });
    if (rc.status !== 'success') throw new Error(`${functionName} reverted ${hash}`);
    return rc;
  }
  const read = (address, abiX, functionName, args = []) => pub.readContract({ address, abi: abiX, functionName, args });
  async function setTime(ts) {
    const last = Number((await pub.getBlock()).timestamp);
    if (ts <= last) return; // never move the chain backwards
    await pub.request({ method: 'evm_setNextBlockTimestamp', params: [Math.floor(ts)] });
    await pub.request({ method: 'evm_mine', params: [] });
  }
  const sqrtAtTick = (t) => BigInt(Math.floor(Math.sqrt(Math.pow(1.0001, t)) * 2 ** 96));
  const MIN_SQRT = 4295128740n, MAX_SQRT = 1461446703485210103287273052203988822378723970341n;
  const TS = { takeClaims: false, settleUsingBurn: false };
  const tickNow = async () => Number((await read(dep.hook, HOOK, 'spot', [pid]))[1]);
  async function moveTo(target) {
    // compare sqrt prices, not ticks: a move that ended exactly on its limit can read back as the tick below it
    const [cur] = await read(dep.hook, HOOK, 'spot', [pid]);
    const lim = sqrtAtTick(target);
    if (lim === cur) return;
    await send(keeper, dep.swapRouter, SWAP, 'swap', [key, { zeroForOne: lim < cur, amountSpecified: -(10n ** 30n), sqrtPriceLimitX96: lim }, TS, '0x']);
  }
  // a round trip of `a` raw USDC: earns the pool 2 x 0.3% of it in fees and ends near the same price
  async function roundTrip(a) {
    if (a < 1_000_000n) return;
    await send(keeper, dep.swapRouter, SWAP, 'swap', [key, { zeroForOne: usdcIs0, amountSpecified: -a, sqrtPriceLimitX96: usdcIs0 ? MIN_SQRT : MAX_SQRT }, TS, '0x']);
    await send(keeper, dep.swapRouter, SWAP, 'swap', [key, { zeroForOne: !usdcIs0, amountSpecified: a, sqrtPriceLimitX96: !usdcIs0 ? MIN_SQRT : MAX_SQRT }, TS, '0x']);
  }

  // the pool's fee growth, read straight from the PoolManager's storage (StateLibrary layout)
  const Q96 = 2 ** 96, Q128 = 2n ** 128n;
  const stateSlot = BigInt(keccak256(encodeAbiParameters([{ type: 'bytes32' }, { type: 'uint256' }], [pid, 6n])));
  const slotAt = async (off) => BigInt(await pub.getStorageAt({ address: dep.poolManager, slot: toHex(stateSlot + off, { size: 32 }) }));
  async function poolState() {
    const [sqrtX96] = await read(dep.hook, HOOK, 'spot', [pid]);
    const liq = (await slotAt(3n)) & ((1n << 128n) - 1n);
    return { fg0: await slotAt(1n), fg1: await slotAt(2n), sp: Number(sqrtX96) / Q96, liq };
  }
  // fee yield between two snapshots, as BandMath.feeYield: (dfg0 * sqrtP + dfg1 / sqrtP) / 2
  const yieldOf = (a, b, sp) => ((Number(b.fg0 - a.fg0) / Number(Q128)) * sp + Number(b.fg1 - a.fg1) / Number(Q128) / sp) / 2;
  const poolUSDC = (st) => (usdcIs0 ? (2 * Number(st.liq)) / st.sp : 2 * Number(st.liq) * st.sp);

  // the Read, as on the page: yesterday, awake (near the edge or swinging), time of day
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

  // the real path, as on the page: price interpolated between hourly closes, fees follow hourly volume
  const r0 = path.closes[0], cum = [];
  { let s = 0; for (const v of path.vols) cum.push((s += v)); }
  const ratioAt = (t) => { t = Math.max(0, Math.min(168, t)); const i = Math.min(Math.floor(t), path.closes.length - 1), j = Math.min(i + 1, path.closes.length - 1), u = t - Math.floor(t); return (path.closes[i] * (1 - u) + path.closes[j] * u) / r0; };
  const feeAt = (t) => (path.fTotal * cum[Math.max(0, Math.min(Math.floor(t), cum.length - 1))]) / cum[cum.length - 1];

  const clock = await read(dep.hook, HOOK, 'clocks', [pid]);
  const start = Number(clock[0]);
  const tick0 = await tickNow();
  if (Number((await pub.getBlock()).timestamp) > start + 600) throw new Error('this pool already ran; restart anvil and redeploy');

  // fund the bettors and "you" ($1,000 like the offline page, plus launch tokens and approvals so the page can add liquidity)
  const MAX = 2n ** 256n - 1n, you = addrs[YOU_INDEX];
  for (const a of [...bettors.map((b) => b.address), you]) {
    await send(a, dep.usdc, ERC20, 'mint', [a, USDC(a === you ? 1_000 : 50_000)]);
    await send(a, dep.usdc, ERC20, 'approve', [dep.market, MAX]);
  }
  await send(you, dep.launch, ERC20, 'mint', [you, 10n ** 30n]);
  await send(you, dep.launch, ERC20, 'approve', [dep.lpRouter, MAX]);
  await send(you, dep.usdc, ERC20, 'approve', [dep.lpRouter, MAX]);
  const [sqrt0] = await read(dep.hook, HOOK, 'spot', [pid]);

  const st = { k: 0, done: false, bets: 0, paused: 0, lpPaid: [], donations: [] };
  let ticksToday = [tick0], yBroke = false, dayStart = await poolState(), donated = 0;
  log(`Replaying ${path.ticker} (${which}) on pool ${pid.slice(0, 10)}…  launch tick ${tick0}\n`);

  // one 15-minute step of the week; returns false when the week is over
  async function step() {
    if (st.done) return false;
    const k = st.k, h = Math.floor(k / 4), q = k % 4, d = Math.floor(h / 24), hod = h % 24;
    await setTime(start + k * QTR + 30);
    if (h > 0 && hod === 0 && q === 0) {
      const pd = d - 1;
      const before = await poolState();
      await send(keeper, dep.market, MARKET, 'settle', [pid, pd]); // also opens today: the fee snapshot is taken here
      const after = await poolState();
      dayStart = before;
      donated = yieldOf(before, after, after.sp);
      st.donations.push(donated);
      const [hold, brk, , toLPs, avgTick, , broke] = await read(dep.market, MARKET, 'rounds', [pid, pd]);
      const day = await read(dep.hook, HOOK, 'getDay', [pid, pd]);
      yBroke = broke;
      st.lpPaid.push(toLPs);
      log(`D${pd + 1}  fees ${(Number(day.feeYield) / 1e16).toFixed(1)}%  band ${pctT(-day.halfWidth * sign).padStart(5)} / ${pctT(day.halfWidth * sign).padStart(5)}  avg ${pctT(avgTick - day.openTick).padStart(6)}  ${broke ? 'BROKE' : 'held '}  Hold ${fmt$(hold).padStart(8)}  Break ${fmt$(brk).padStart(7)}  → LPs ${fmt$(toLPs)}`);
      if (d >= 7) { st.done = true; return false; }
      ticksToday = [await tickNow()];
    }
    // each quarter-hour holds the price at its midpoint, so the time-weighted average matches the real path
    await moveTo(Math.round(tick0 + (sign * Math.log(ratioAt(h + (q + 0.5) / 4))) / LN));
    if (q === 3) {
      // trading that earns this hour's real fee yield, on top of what the moves earned; the LP donation is not counted
      const s = await poolState();
      const organic = yieldOf(dayStart, s, s.sp) - donated;
      const want = feeAt(h + 1) - feeAt(d * 24);
      if (want > organic) await roundTrip(BigInt(Math.floor(((want - organic) * poolUSDC(s)) / 0.006)));
    }
    if (q === 0) {
      const tick = await tickNow();
      ticksToday.push(tick);
      if (hod < 18) await crowd(d, hod, tick);
    }
    st.k++;
    return true;
  }

  // scripted bettors read the day and bet on value until 18:00
  async function crowd(d, hod, tick) {
    await setTime(start + st.k * QTR + 40); // a fresh block, so the hook's start-of-block tick is today's price
    await send(keeper, dep.hook, HOOK, 'checkpoint', [key]);
    const day = await read(dep.hook, HOOK, 'getDay', [pid, d]);
    const rd = readAt({ d, hod, tick, open: day.openTick, hw: day.halfWidth, ticksToday, yBroke });
    if (rd.out) { st.paused++; return; }
    const tries = rd.awake ? 3 : 1;
    for (let k = 0; k < tries; k++) {
      if (R() > (rd.awake ? 0.75 : 0.35)) continue;
      const b = bettors[Math.floor(R() * bettors.length)];
      const amt = Math.round(Math.exp(3 + R() * 3.4) / 10) * 10 + 10;
      const [H, B] = await read(dep.market, MARKET, 'rounds', [pid, d]);
      const a = Number(USDC(amt)), qB = 1 + (0.7 * Number(H)) / (Number(B) + a), qH = 1 + (0.7 * Number(B)) / (Number(H) + a);
      const side = R() < (qB * rd.p > qH * (1 - rd.p) ? 0.8 : 0.2) ? 1 : 0;
      try { await send(b.address, dep.market, MARKET, 'bet', [pid, side, USDC(amt)]); st.bets++; } catch { /* over the cap */ }
    }
  }

  // after the week: everyone claims; returns lines for the summary
  async function claimAll() {
    const out = [];
    for (const who of [{ name: 'team', address: keeper }, ...bettors, { name: 'you', address: addrs[YOU_INDEX] }]) {
      let got = 0n, staked = 0n;
      for (let d = 0; d < 7; d++) {
        const [hs, bs] = await read(dep.market, MARKET, 'stakeOf', [pid, d, who.address]);
        staked += hs + bs;
        if (hs + bs > 0n && !(await read(dep.market, MARKET, 'claimed', [pid, d, who.address]))) {
          got += await read(dep.market, MARKET, 'claimable', [pid, d, who.address]);
          await send(who.address, dep.market, MARKET, 'claim', [pid, d]);
        }
      }
      if (staked) out.push({ name: who.name, staked, got });
    }
    return out;
  }

  return {
    step, claimAll, st, dep, path, pid, start, HOUR, QTR, tick0, sign, fmt$, addrs, sqrt0, usdcIs0, stateSlot: toHex(stateSlot, { size: 32 }),
    names: Object.fromEntries([[keeper.toLowerCase(), 'team'], ...bettors.map((b) => [b.address.toLowerCase(), b.name]), [addrs[YOU_INDEX].toLowerCase(), 'you']]),
    marketBalance: () => read(dep.usdc, ERC20, 'balanceOf', [dep.market]),
    hour: () => st.k / 4,
  };
}
