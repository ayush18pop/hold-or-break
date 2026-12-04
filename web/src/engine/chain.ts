/* Chain mode: every number comes from the real contracts.
   Price: the PoolManager's Swap logs. Band and open: hook.getDay. The live average after 18:00: the hook's own clock.
   Pots and the feed: the market's Bet logs. Results: Settled logs.
   Writes go one of two ways:
   - the local demo (demo/serve.mjs) keeps "you" unlocked on anvil, so there is no wallet prompt;
   - on a public chain the connected wallet signs (window.ethereum). */
import { keccak256, encodePacked, toHex } from 'viem';
import { activeProvider, choose as pickWallet, restoreWallet, type Wallet } from './wallets';
import { S, SC, CH, setChain, setPoolLiq, sc, marks, settleDay, toast, emit, fmt$, dayOf, day, state, DAY, BETS_CLOSE, H_END, TEAM_DAY, BREAK_CAP, type ChainView, type Pots } from './model';

export type ChainConfig = {
  which: string; ticker: string; poolId: string; start: number; hour: number; tick0: number; sign: number; names: Record<string, string>;
  you: string; team: string; sqrt0: string; usdcIs0: boolean; stateSlot: string; myPosSlot?: string; path?: number[];
  dep: { poolManager: string; hook: string; market: string; usdc: string; lpRouter: string; swapRouter: string; currency0: string; currency1: string; launch?: string; block?: number };
  /** where reads go; default the same-origin /rpc proxy */ rpc?: string;
  /** network label and id for the wallet */ network?: string; chainId?: number;
  /** true on the local demo: "you" is an unlocked anvil account */ unlocked?: boolean;
  /** the demo server can pause and speed up the replay */ drivable?: boolean;
  /** public chain: where to send a visitor for test USDC (backend /faucet), and the wallet's network details */
  faucet?: string; publicRpc?: string; explorer?: string | null;
  /** every launch on this deploy; the page shows one at a time (?launch=which) */
  launches?: { which: string; ticker: string; poolId: string; start: number }[];
};
export const ZERO = '0x0000000000000000000000000000000000000000';

const SEL = { rounds: '4609e131', sponsorsOf: '60e45071', sponsors: '4b56006f', sponsor: '1c79d925', withdrawSponsor: 'acbb0749', allowance: 'dd62ed3e', approve: '095ea7b3', getDay: 'fce4b751', clocks: 'f0698435', spot: '48c85c39', isInside: '9b957bd5', balanceOf: '70a08231', claimable: 'af617a82', bet: 'b6fddc86', claim: '1c5c123f', modLiq: '5a6bcfda' };
const TOPIC = {
  bet: '0xed0eafbe837b397f4566885217b04db63a692e816ee0a3354c16396595f1002f',
  settled: '0x12a1da9ddddc4d49b1d65ece6f4afd733627c133b08bd50575bf986a3ff4f09f',
  swap: '0x40e9cecb9f5f1f1c5b9c97dec2917b7ee92e57ba5563708daca94dd84ad7112f',
};
const REFUSED: Record<string, string> = {
  '0x9e87fac8': 'Not placed: the price was outside the band when this block started.',
  '0xf1bc8800': 'Not placed: bets closed at 18:00.',
  '0x1392f877': "Not placed: Break is at today's cap.",
  '0x8af09ad4': 'Not placed: the week is over.',
  '0x4015a4a6': 'This wallet already sponsors this launch.',
  '0xd25e6c85': 'This launch already has 4 sponsors, the most it takes.',
  '0x1f2a2005': 'Enter an amount.',
};
/* Solidity's Panic(uint256) (selector 0x4e487b71): a built-in check failed inside the contract, not a message the contract wrote.
   The code says which check (0x11 overflow, 0x12 divide by zero, 0x32 index out of range, ...). Reported with the code so it can be traced. */
const PANIC: Record<number, string> = { 0x01: 'an assert failed', 0x11: 'arithmetic overflow or underflow', 0x12: 'division by zero', 0x21: 'a value out of range', 0x22: 'bad storage encoding', 0x31: 'pop on an empty list', 0x32: 'index out of range', 0x41: 'too much memory', 0x51: 'call to an empty function' };
export function panicText(d: unknown): string {
  if (typeof d !== 'string' || !d.startsWith('0x4e487b71') || d.length < 74) return '';
  const code = Number(BigInt('0x' + d.slice(10, 74)));
  return `Not placed: the contract stopped on an internal check (panic 0x${code.toString(16)}: ${PANIC[code] ?? 'unknown'}). Nothing was taken. Send this code to the team.`;
}
const w32 = (v: string | number | bigint) => (typeof v === 'string' ? v.replace(/^0x/, '').toLowerCase().padStart(64, '0') : BigInt.asUintN(256, BigInt(v)).toString(16).padStart(64, '0'));
const enc = (sel: string, ...a: (string | number | bigint)[]) => '0x' + sel + a.map(w32).join('');
const words = (h: string) => { h = (h || '0x').replace(/^0x/, ''); const o: bigint[] = []; for (let i = 0; i + 64 <= h.length; i += 64) o.push(BigInt('0x' + h.slice(i, i + 64))); return o; };
const i256 = (x: bigint) => BigInt.asIntN(256, x);
export const short = (a: string) => a.slice(0, 6) + '…' + a.slice(-4);

type RpcRes = { result?: any; error?: { message: string; data?: any } };
let rid = 0;
function rpcAt(url: string) {
  return async (calls: [string, unknown[]][]): Promise<RpcRes[]> => { // one batched JSON-RPC request
    const body = calls.map(([method, params]) => ({ jsonrpc: '2.0', id: ++rid, method, params }));
    const r = await (await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).json();
    const by: Record<number, RpcRes> = {}; for (const x of r) by[x.id] = x; return body.map(b => by[b.id]);
  };
}
/** The position slot in the PoolManager for a full-range position owned by the LP router with salt = your address. */
export function positionSlot(stateSlot: string, lpRouter: string, you: string) {
  return keccak256(encodePacked(['bytes32', 'bytes32'], [
    keccak256(encodePacked(['address', 'int24', 'int24', 'bytes32'], [lpRouter as `0x${string}`, -887220, 887220, toHex(BigInt(you), { size: 32 })])),
    toHex(BigInt(stateSlot) + 6n, { size: 32 }),
  ]));
}

type Day = { opened: boolean; hasClose: boolean; hasEnd: boolean; openTick: number; hw: number; openSqrt: bigint; cumClose: bigint };
type Bet = { t: number; day: number; side: 'hold' | 'break'; amt: number; who: string; mine: boolean; team: boolean };

export async function chainStart(cfg: ChainConfig) {
  const rpc = rpcAt(cfg.rpc || '/rpc');
  const Q96 = 2 ** 96, dep = cfg.dep, pid = cfg.poolId, HR = cfg.hour, start = cfg.start, sgn = cfg.sign, sp0 = Number(BigInt(cfg.sqrt0)) / Q96;
  const you = cfg.you.toLowerCase(), team = cfg.team.toLowerCase(), names = Object.fromEntries(Object.entries(cfg.names).map(([k, v]) => [k.toLowerCase(), v]));
  const myPosSlot = cfg.myPosSlot || positionSlot(cfg.stateSlot, dep.lpRouter, cfg.you);
  const call = (to: string, data: string, tag = 'latest'): [string, unknown[]] => ['eth_call', [{ to, data }, tag]];
  const ratio = (sqrtX96: bigint | number) => (Number(sqrtX96) / Q96 / sp0) ** (2 * sgn); // launch price now ÷ at launch

  const q: number[] = [], days: (Day | undefined)[] = [], bets: Bet[] = [], teamSeen: boolean[] = [];
  let ts = start, seen = Math.max(0, Number(dep.block || 1) - 1), spotR = 1, spotSqrt = sp0, spotTick = 0, clk: { tLast: number; cum: bigint } | null = null, poolL = 0n, pendingAmt: number | null = null, marksAt = -1;
  const C: ChainView & { poll: () => Promise<void> } = {
    t: 0, inside: true, days: days as any, settled: [], claimable: [], placing: false, err: '', errKey: '', lpBusy: false, playing: !cfg.drivable, live: false, fails: 0, block: 0,
    label: cfg.network || 'local chain', drivable: !!cfg.drivable, you: cfg.you, txs: [], info: { hook: dep.hook, market: dep.market, pool: pid },
    openR: d => ratio(days[d]!.openSqrt),
    avgR: d => { const x = C.settled[d]!, o = days[d]!; return 1.0001 ** (sgn * (x.avgTick - o.openTick)); },
    avg: (d, t) => { // undefined = not known from the chain; the page falls back to its own average of the chain's prices
      if (C.settled[d] && days[d] && t >= (d + 1) * DAY - 1e-9) return C.avgR(d);
      const o = days[d]; if (!o || !clk || d !== dayOf(C.t) || t < C.t - 1e-6 || !o.hasClose) return undefined;
      const closeTs = start + (d * DAY + BETS_CLOSE) * HR, now = ts; if (now <= closeTs) return null;
      const cum = clk.cum + BigInt(spotTick) * BigInt(now - clk.tLast), avgTick = Number(cum - o.cumClose) / (now - closeTs);
      return 1.0001 ** (sgn * (avgTick - o.openTick));
    },
    price: t => { // the chain's 15-minute steps, drawn through their midpoints, up to now
      if (t >= C.t) return spotR; if (t <= 0) return 1;
      const u = t * 4 - 0.5, i = Math.floor(u), f = u - i, kNow = Math.floor(C.t * 4);
      const at = (k: number): number => (k < 0 ? 1 : k >= kNow ? spotR : q[k] ?? at(k - 1));
      const a = at(i), b = i + 1 >= kNow ? spotR : at(i + 1);
      if (i + 1 >= kNow) { const ta = (i + 0.5) / 4; return a + (spotR - a) * Math.min(1, (t - ta) / Math.max(1e-6, C.t - ta)); }
      return a * (1 - f) + b * f;
    },
    pots: (d, t): Pots => {
      let H = 0, B = 0; const n = new Set<string>();
      for (const b of bets) { if (b.day !== d || b.t > t) continue; if (b.side === 'hold') H += b.amt; else B += b.amt; if (!b.team) n.add(b.who); }
      if (!teamSeen[d] && d < 7) H += TEAM_DAY; // the sponsor's Hold goes in with the day's first bet
      return { H, B, n: n.size };
    },
    bet: async () => {
      if (C.placing || S.amt <= 0 || S.amt > S.bal || state(S.t) !== 'open') return; const d = dayOf(S.t), o = day(d, S.t); if (S.side === 'break' && S.amt > BREAK_CAP - o.P.B) return;
      const side = S.side, amt = S.amt; C.placing = true; C.errKey = ''; emit();
      const err = (await allow(dep.usdc, dep.market, BigInt(Math.round(amt * 1e6)))) || (await tx(dep.market, enc(SEL.bet, pid, side === 'break' ? 1 : 0, BigInt(Math.round(amt * 1e6))), `Bet ${fmt$(amt)} on ${side === 'hold' ? 'Hold' : 'Break'}`));
      if (!err) { await C.poll(); await C.poll(); } // a read already in flight may predate the bet; the second one has its Bet log
      C.placing = false;
      if (err) { C.err = err; C.errKey = side + '|' + amt; emit(); return; }
      S.justBet = performance.now(); emit(); setTimeout(emit, 1450); if (S.sheet) setTimeout(() => { S.sheet = false; emit(); }, 700);
    },
    addLP: async () => {
      if (C.lpBusy || S.lpAmt <= 0 || S.lpAmt > 2 * S.bal) return; C.lpBusy = true; emit();
      // full range; the position is worth 2L/sqrtP in USDC when USDC is token0, else 2L*sqrtP
      const amt = S.lpAmt, raw = amt * 1e6, L = BigInt(Math.floor(cfg.usdcIs0 ? (raw * spotSqrt) / 2 : raw / (2 * spotSqrt)));
      // the test router owns every position, so "you" use your address as the salt: your own position
      const data = enc(SEL.modLiq, dep.currency0, dep.currency1, 3000, 60, dep.hook, -887220, 887220, L, cfg.you, 0x140, 0);
      pendingAmt = amt; // set before sending: a background poll may see the new position before tx() returns
      const err = (await allow(dep.currency0, dep.lpRouter, MAX)) || (await allow(dep.currency1, dep.lpRouter, MAX)) || (await tx(dep.lpRouter, data, `Add ${fmt$(amt)} liquidity`));
      C.lpBusy = false;
      if (err) { pendingAmt = null; toast(err.replace('Not placed', 'Not added'), 'var(--text)'); return; }
      await C.poll(); await C.poll();
      toast(`Added <b>${fmt$(amt)}</b>. It earns from bets at midnight.`, 'var(--text)'); if (S.sheet) setTimeout(() => { S.sheet = false; emit(); }, 500);
    },
    drive: async o => {
      if (!cfg.drivable) return;
      const st = await (await fetch('/chain/drive', { method: 'POST', body: JSON.stringify(o) })).json(); C.playing = st.playing; S.speed = st.speed; emit();
    },
    poll: async () => {},
  };

  async function send(to: string, data: string): Promise<{ hash?: string; error?: string }> {
    if (cfg.unlocked) {
      const [r] = await rpc([['eth_sendTransaction', [{ from: cfg.you, to, data, gas: '0x4c4b40' }]]]);
      return r.error ? { error: r.error.message } : { hash: r.result };
    }
    const eth = activeProvider(); if (!eth) return { error: 'No wallet found.' };
    // our own gas limit, with room: a call that crosses one of the hook's time boundaries (18:00, midnight) between the estimate and
    // its block does more work (the keeper hit the same thing); wallets that estimate exactly would run out of gas
    const [est] = await rpc([['eth_estimateGas', [{ from: cfg.you, to, data }]]]);
    const gas = est.result ? '0x' + ((BigInt(est.result) * 13n) / 10n + 80000n).toString(16) : undefined;
    try { return { hash: await eth.request({ method: 'eth_sendTransaction', params: [{ from: cfg.you, to, data, ...(gas ? { gas } : {}) }] }) }; }
    catch (e: any) { return { error: e?.code === 4001 ? 'You cancelled it in your wallet.' : e?.message || 'The wallet refused it.' }; }
  }
  const MAX = (1n << 255n);
  /** Approve once (to the max) when the allowance is short. The local demo pre-approves, so this is a no-op there. */
  async function allow(token: string, spender: string, need: bigint) {
    if (cfg.unlocked) return '';
    const [a] = await rpc([call(token, enc(SEL.allowance, cfg.you, spender))]); if (!a.error && words(a.result)[0] >= need) return '';
    return tx(token, enc(SEL.approve, spender, (1n << 256n) - 1n), 'Approve');
  }
  async function tx(to: string, data: string, what: string) { // simulate first, so a refusal comes back as a plain reason
    const [sim] = await rpc([['eth_call', [{ from: cfg.you, to, data }, 'latest']]]);
    if (sim.error) { const d = (sim.error.data && (sim.error.data.data || sim.error.data)) || ''; const sel = typeof d === 'string' ? d.slice(0, 10) : ''; return REFUSED[sel] || panicText(d) || `Not placed: the chain refused it (${sel || sim.error.message}).`; }
    const s = await send(to, data); if (s.error) return `Not sent: ${s.error}`;
    let rc: any = null; for (let i = 0; i < 600 && !rc; i++) { [rc] = (await rpc([['eth_getTransactionReceipt', [s.hash]]])).map(x => x.result); if (!rc) await new Promise(r => setTimeout(r, cfg.unlocked ? 50 : 500)); }
    C.txs.unshift({ hash: s.hash!, what, ok: !!rc && rc.status === '0x1', block: rc ? parseInt(rc.blockNumber, 16) : 0 }); C.txs.length = Math.min(C.txs.length, 5);
    return rc && rc.status === '0x1' ? '' : 'Not placed: the transaction reverted.';
  }

  let sponsorKey = '-', sponsorTick = 0;
  async function readSponsors(list: string[]) {
    if (!list.length) { C.sponsors = []; return; }
    const r = await rpc(list.map(a => call(dep.market, enc(SEL.sponsors, pid, a))));
    C.sponsors = list.map((a, i) => { const w = words(r[i].result || '0x'); return { who: a, name: names[a.toLowerCase()] || short(a), perDay: Number(w[1] || 0n) / 1e6, balance: Number(w[2] || 0n) / 1e6, mine: a.toLowerCase() === you }; });
    emit();
  }
  C.claimAll = async () => {
    if (C.claiming) return; C.claiming = true; emit();
    let got = 0, err = '';
    for (let d = 0; d < 7; d++) {
      if (!(C.claimable[d] > 0)) continue;
      const e = await tx(dep.market, enc(SEL.claim, pid, d), `Claim day ${d + 1}`);
      if (e) { err = e; break; }
      got += C.claimable[d]; C.claimable[d] = 0;
    }
    C.claiming = false; await C.poll();
    toast(err ? err.replace('Not placed', 'Not claimed') : `Claimed <b>${fmt$(got)}</b> to your wallet.`, err ? 'var(--text)' : 'var(--hold)');
  };
  C.removeLP = async (frac: number) => {
    if (C.lpBusy || !C.pos) return; C.lpBusy = true; emit();
    const L = frac >= 1 ? C.pos.L : (C.pos.L * BigInt(Math.round(frac * 1000))) / 1000n;
    const data = enc(SEL.modLiq, dep.currency0, dep.currency1, 3000, 60, dep.hook, -887220, 887220, -L, cfg.you, 0x140, 0);
    const err = await tx(dep.lpRouter, data, `Remove ${Math.round(frac * 100)}% liquidity`);
    if (!err) { // a removal is its own entry (negative), so the history stays true and the sum matches the chain's position
      S.lps.push({ t: C.t, amt: -(C.pos ? C.pos.usd * frac : 0), L: -L });
      await C.poll(); await C.poll();
      toast(`Removed ${Math.round(frac * 100)}%. The tokens and what they earned are back in your wallet.`, 'var(--text)');
    } else toast(err.replace('Not placed', 'Not removed'), 'var(--text)');
    C.lpBusy = false; emit();
  };
  C.sponsor = async (perDay: number) => {
    const raw = BigInt(Math.round(perDay * 1e6)), left = Math.max(1, 7 - Math.floor(C.t / DAY) - ((C.t % DAY) >= BETS_CLOSE ? 1 : 0));
    const err = (await allow(dep.usdc, dep.market, raw * BigInt(left))) || (await tx(dep.market, enc(SEL.sponsor, pid, raw), `Sponsor ${fmt$(perDay)} a day`));
    sponsorKey = '-'; await C.poll(); return err.replace('Not placed', 'Not sponsored');
  };
  C.withdrawSponsor = async () => {
    const err = await tx(dep.market, enc(SEL.withdrawSponsor, pid), 'Withdraw sponsorship');
    sponsorKey = '-'; await C.poll(); return err.replace('Not placed', 'Not withdrawn');
  };

  // The week's own block range, found by sampling block times: a late visitor (days after the week) never scans the empty blocks in between.
  const stamp = async (nums: number[]) => (await rpc(nums.map(b => ['eth_getBlockByNumber', ['0x' + b.toString(16), false]] as [string, unknown[]]))).map(x => parseInt(x.result.timestamp, 16));
  const blockAt = async (T: number, lo: number, hi: number, after: boolean) => { // the first block at or after T (after) or the last at or before it
    for (let pass = 0; pass < 3 && hi - lo > 64; pass++) {
      const k = 24, nums = Array.from({ length: k + 1 }, (_, i) => Math.round(lo + ((hi - lo) * i) / k)), t = await stamp(nums);
      let i = t.findIndex(x => x >= T); if (i < 0) i = k; if (i === 0) return after ? lo : lo;
      lo = nums[i - 1]; hi = nums[i];
    }
    return after ? hi : lo;
  };
  let range: { lo: number; hi: number } | null = null, caught = false;
  const WIN = 900, MAXWIN = 12; // this RPC refuses ranges over 1,000 blocks; 12 windows per read
  let busy: Promise<void> | null = null;
  C.poll = () => {
    if (busy) return busy;
    return (busy = (async () => {
      try {
        const [bn] = await rpc([['eth_blockNumber', []]]); const n = parseInt(bn.result, 16), tag = '0x' + n.toString(16);
        if (!range) {
          const [nowTs] = await stamp([n]), end = start + 168 * HR, lo0 = seen + 1;
          const lo = nowTs - start > 2 * HR && n - lo0 > WIN * MAXWIN ? Math.max(lo0, (await blockAt(start - HR, lo0, n, false)) - 1) : lo0;
          const hi = nowTs > end + 24 * HR && n - lo > WIN * MAXWIN ? await blockAt(end + HR, lo, n, true) : Infinity;
          range = { lo, hi }; seen = Math.max(seen, lo - 1);
        }
        // swaps and bets in the week's range, up to 12 windows of 900 blocks a read
        const last = Math.min(n, range.hi), wins: [number, number][] = [];
        for (let a = seen + 1; a <= last && wins.length < MAXWIN; a += WIN) wins.push([a, Math.min(last, a + WIN - 1)]);
        const upTo = wins.length ? wins[wins.length - 1][1] : Math.max(seen, last);
        const need: number[] = []; for (let d = 0; d < 7; d++) if (!days[d] || !days[d]!.hasEnd) need.push(d); // all unfinished days: a reload late in the week needs them all
        const r = await rpc([
          ['eth_getBlockByNumber', [tag, false]], call(dep.hook, enc(SEL.clocks, pid), tag), call(dep.hook, enc(SEL.spot, pid), tag), call(dep.hook, enc(SEL.isInside, pid), tag),
          call(dep.usdc, enc(SEL.balanceOf, cfg.you), tag), ['eth_getStorageAt', [dep.poolManager, '0x' + (BigInt(cfg.stateSlot) + 3n).toString(16), tag]], ['eth_getStorageAt', [dep.poolManager, myPosSlot, tag]],
          ['eth_chainId', []], ['eth_chainId', []], // (slots 7 and 8, kept so the indexes below stay put; the logs are read at the end)
          ...need.map(d => call(dep.hook, enc(SEL.getDay, pid, d), tag)),
          // your position's fee checkpoints and the pool's fee growth (fees owed = L × growth since), your launch tokens, the sponsors
          ['eth_getStorageAt', [dep.poolManager, '0x' + (BigInt(myPosSlot) + 1n).toString(16), tag]], ['eth_getStorageAt', [dep.poolManager, '0x' + (BigInt(myPosSlot) + 2n).toString(16), tag]],
          ['eth_getStorageAt', [dep.poolManager, '0x' + (BigInt(cfg.stateSlot) + 1n).toString(16), tag]], ['eth_getStorageAt', [dep.poolManager, '0x' + (BigInt(cfg.stateSlot) + 2n).toString(16), tag]],
          dep.launch ? call(dep.launch, enc(SEL.balanceOf, cfg.you), tag) : ['eth_chainId', []], call(dep.market, enc(SEL.sponsorsOf, pid), tag),
          // each day's result straight from the market (no log scan): hold, brk, toWinners, toLPs, avgTick, settled, broke
          ...[0, 1, 2, 3, 4, 5, 6].map(d => call(dep.market, enc(SEL.rounds, pid, d), tag)),
          ...wins.flatMap(([a, b]) => [['eth_getLogs', [{ address: dep.poolManager, topics: [TOPIC.swap, pid], fromBlock: '0x' + a.toString(16), toBlock: '0x' + b.toString(16) }]], ['eth_getLogs', [{ address: dep.market, topics: [TOPIC.bet, pid], fromBlock: '0x' + a.toString(16), toBlock: '0x' + b.toString(16) }]]] as [string, unknown[]][]),
        ]);
        if (r.some(x => x.error)) throw new Error('read failed');
        ts = parseInt(r[0].result.timestamp, 16); C.block = n;
        const ck = words(r[1].result); clk = { tLast: Number(ck[1]), cum: i256(ck[2]) };
        const sp = words(r[2].result); spotSqrt = Number(sp[0]) / Q96; spotR = ratio(sp[0]); spotTick = Number(i256(sp[1]));
        { const P = spotSqrt * spotSqrt; C.priceUSD = cfg.usdcIs0 ? 1e12 / P : P * 1e12; } // raw price → $ per token (USDC 6 decimals, token 18)
        C.inside = words(r[3].result)[0] === 1n;
        const bal = cfg.you === ZERO ? 0 : Number(words(r[4].result)[0]) / 1e6; if (Math.abs(bal - S.bal) > 0.005) { const up = bal > S.bal; S.bal = bal; if (up && seen) S.balBump++; }
        poolL = BigInt(r[5].result) & ((1n << 128n) - 1n);
        const posL = cfg.you === ZERO ? 0n : BigInt(r[6].result) & ((1n << 128n) - 1n), known = S.lps.reduce((a, l) => a + (l.L || 0n), 0n); // your position, from the chain
        if (posL > known) { const v = (cfg.usdcIs0 ? (2 * Number(posL - known)) / spotSqrt : 2 * Number(posL - known) * spotSqrt) / 1e6; S.lps.push({ t: (ts - start) / HR, amt: pendingAmt ?? Math.round(v), L: posL - known }); pendingAmt = null; }
        // donate() pays in-range liquidity pro rata, so your share is your L over the pool's L; POOL_LIQ makes the page's share formula equal that
        const poolUSD = (cfg.usdcIs0 ? (2 * Number(poolL)) / spotSqrt : 2 * Number(poolL) * spotSqrt) / 1e6, myL = S.lps.reduce((a, l) => a + (l.L || 0n), 0n), mine$ = S.lps.reduce((a, l) => a + l.amt, 0);
        setPoolLiq(myL > 0n ? (mine$ * Number(poolL - myL)) / Number(myL) : Math.max(1, poolUSD));
        { // your position: value, halves, earned (full range, so fee growth inside = global growth since the ticks were set at deploy)
          const X = 9 + need.length, big = (h: string) => BigInt(h || '0x0'), U = (1n << 256n) - 1n, Q128 = 1n << 128n;
          const owed0 = (posL * ((big(r[X + 2].result) - big(r[X].result)) & U)) / Q128, owed1 = (posL * ((big(r[X + 3].result) - big(r[X + 1].result)) & U)) / Q128;
          const P = spotSqrt * spotSqrt, toUSD = (a0: bigint, a1: bigint) => (cfg.usdcIs0 ? Number(a0) + Number(a1) / P : Number(a0) * P + Number(a1)) / 1e6;
          const half0 = Number(posL) / spotSqrt, half1 = Number(posL) * spotSqrt; // raw amounts of token0 and token1 in a full-range position
          C.pos = posL > 0n ? { L: posL, usd: toUSD(BigInt(Math.floor(half0)), BigInt(Math.floor(half1))) + toUSD(owed0, owed1), usdc: (cfg.usdcIs0 ? half0 : half1) / 1e6, tok: (cfg.usdcIs0 ? half1 : half0) / 1e18, earned: toUSD(owed0, owed1) } : null;
          C.tokBal = dep.launch && cfg.you !== ZERO ? Number(words(r[X + 4].result)[0]) / 1e18 : 0;
          const sp = words(r[X + 5].result), list = sp.slice(2, 2 + Number(sp[1] || 0n)).map(w => '0x' + w.toString(16).padStart(40, '0'));
          if (list.join() !== sponsorKey || ++sponsorTick % 8 === 0) { sponsorKey = list.join(); void readSponsors(list); }
        }
        need.forEach((d, i) => { const x = words(r[9 + i].result); if (x[0] === 1n) days[d] = { opened: true, hasClose: x[1] === 1n, hasEnd: x[2] === 1n, openTick: Number(i256(x[3])), hw: Number(i256(x[4])), openSqrt: x[5], cumClose: i256(x[6]) }; });
        const RX = 9 + need.length + 6, logs: any[] = r.slice(RX + 7).flatMap(x => x.result || []), nums = [...new Set(logs.filter(l => !l.blockTimestamp).map(l => l.blockNumber))]; // anvil puts blockTimestamp on each log
        const times: Record<string, number> = {}; if (nums.length) { const tb = await rpc(nums.map(b => ['eth_getBlockByNumber', [b, false]] as [string, unknown[]])); tb.forEach((x, i) => (times[nums[i]] = parseInt(x.result.timestamp, 16))); }
        const newSettled: number[] = [];
        for (const l of logs) {
          const lt = ((l.blockTimestamp ? parseInt(l.blockTimestamp, 16) : times[l.blockNumber]) - start) / HR, dat = words(l.data);
          if (l.topics[0] === TOPIC.swap) { const k = Math.floor(lt * 4); if (k >= 0) q[k] = ratio(dat[2]); }
          else if (l.topics[0] === TOPIC.bet) {
            const d = Number(BigInt(l.topics[2])), who = '0x' + l.topics[3].slice(26), isTeam = who === team; if (isTeam) teamSeen[d] = true;
            bets.push({ t: Math.max(d * DAY, lt), day: d, side: dat[0] === 1n ? 'break' : 'hold', amt: Number(dat[1]) / 1e6, who: who === you ? 'you' : names[who] || short(who), mine: who === you, team: isTeam });
          }
        }
        for (let d = 0; d < 7; d++) { if (C.settled[d]) continue; const w = words(r[RX + d].result); if (w[5] === 1n) { C.settled[d] = { broke: w[6] === 1n, avgTick: Number(i256(w[4])), hold: Number(w[0]) / 1e6, brk: Number(w[1]) / 1e6, toLPs: Number(w[3]) / 1e6 }; newSettled.push(d); } }
        seen = upTo; caught = seen >= last; C.t = Math.max(0, Math.min(H_END, (ts - start) / HR));
        // the feed, your bets and the drawn price, through the page's own structures
        const s = sc(); s.ev = bets.filter(b => !b.mine && !b.team).map(b => ({ t: b.t, kind: 'bet' as const, day: b.day, side: b.side, amt: b.amt, who: b.who })).sort((a, b) => a.t - b.t);
        S.mine = bets.filter(b => b.mine).map(b => ({ t: b.t, day: b.day, side: b.side, amt: b.amt })).sort((a, b) => b.t - a.t);
        for (let h = 0; h <= Math.min(168, Math.floor(C.t)); h++) s.ratio[h] = C.price(h);
        const hk = Math.floor(C.t * 4); if (hk !== marksAt) { marksAt = hk; s.marks = marks(s).filter(m => m.t <= C.t); }
        for (const d of newSettled.sort((a, b) => a - b)) {
          if (S.mine.some(b => b.day === d)) {
            const [c] = await rpc([call(dep.market, enc(SEL.claimable, pid, d, cfg.you))]); C.claimable[d] = Number(words(c.result!)[0]) / 1e6;
            settleDay(d, !C.live || !caught); // winnings wait for your Claim (one wallet prompt you asked for, not a surprise one)
          } else settleDay(d, !C.live || !caught); // a day found while catching up is history, not news: no toast
        }
        if (C.fails >= 3) toast('Chain is back.', 'var(--text)'); C.fails = 0;
      } catch { if (++C.fails === 3) toast('Chain offline. Retrying…', 'var(--text)'); }
      finally { busy = null; }
    })());
  };

  setChain(C);
  for (const k of Object.keys(SC)) if (k !== cfg.which) delete SC[k];
  S.sc = cfg.which; Object.assign(SC[cfg.which], { ev: [], marks: [], quote: 'USDC' }); // on this chain it is paired with USDC
  S.wallet = short(cfg.you);
  for (let i = 0; i < 40 && (!caught || i === 0) && C.fails < 3; i++) await C.poll(); // catch up on the whole week before the page shows it
  await C.drive({}); C.live = true;
  setInterval(() => void C.poll(), cfg.unlocked ? 250 : 1500);
  if (cfg.drivable) setInterval(() => void C.drive({}), 1000);
  return C;
}
export const chainOn = () => !!CH;

/* ---------- the wallet (public chain): connect, switch network ---------- */
export { discoverWallets, restoreWallet, listWallets, type Wallet } from './wallets';
/** Whether any wallet is visible yet (the picker lists them; this is for the first render). */
export const hasWallet = () => !!activeProvider();
/** The account the picked wallet already shares with this site, without a prompt. */
export async function knownAccount(): Promise<string | null> {
  const e = (await restoreWallet()) ?? activeProvider(); if (!e) return null;
  try { const a = await e.request({ method: 'eth_accounts' }); return a?.[0] || null; } catch { return null; }
}
/** Ask the picked wallet for accounts and switch it to this deploy's chain (adding the chain when the wallet lacks it). */
export async function connectWallet(cfg: ChainConfig | null, w?: Wallet): Promise<string | null> {
  if (w) pickWallet(w);
  const e = activeProvider(); if (!e) return null;
  const [acct] = await e.request({ method: 'eth_requestAccounts' });
  if (cfg?.chainId) {
    const id = '0x' + cfg.chainId.toString(16);
    try { await e.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: id }] }); }
    catch (err: any) {
      if (err?.code !== 4902 || !cfg.publicRpc) throw err; // 4902: the wallet doesn't know this chain yet
      await e.request({ method: 'wallet_addEthereumChain', params: [{ chainId: id, chainName: cfg.network || 'Unichain Sepolia', nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 }, rpcUrls: [cfg.publicRpc], blockExplorerUrls: cfg.explorer ? [cfg.explorer] : [] }] });
    }
  }
  return acct || null;
}
