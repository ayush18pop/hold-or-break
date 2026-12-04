/* The game model: rules v6, the Read, the offline replay of three real launch weeks, and the page state.
   Ported from design/prototype-v6.src.html. Framework-free: React subscribes through `subscribe` / `getVersion`. */
import DATA from '@/data/launch-paths.json';
import READ_JSON from '@/data/read-table.json';

/* ---------- constants (each with a source or marked placeholder) ---------- */
export const DAY = 24, BETS_CLOSE = 18, H_END = 168; // rules v6: bets close 18:00, the day settles on the average of 18:00-24:00
export const DAY1_FEE = 0.02, FLOOR_FEE = 0.005; // rules v6: day 1 band uses 2%; later days use yesterday's fee yield, floor 0.5%
export const TEAM_DAY = 5000; // placeholder: the team's Hold money per day ($35k for the week)
export const LP_CUT = 0.3; // rules v6: the losing side pays 30% to LPs, 70% to winners
export const BREAK_CAP = 10000; // placeholder: total Break bets per day, kept below the cost of pushing the price
export const HOURS_PER_SEC: Record<number, number> = { 1: 3, 3: 9 }; // replay speed: a day in 8 s at 1x
export let POOL_LIQ = 400000; // placeholder pool size (chain mode: the pool's real value, read live)
export const setPoolLiq = (v: number) => { POOL_LIQ = v; };

const READ = READ_JSON as unknown as Record<string, [number, number]>;

/* ---------- formatting ---------- */
export const fmt$ = (v: number) => { const a = Math.abs(v); return (v < 0 ? '−' : '') + '$' + (a >= 1e5 ? Math.round(a / 1e3) + 'k' : a >= 1e4 ? (a / 1e3).toFixed(1) + 'k' : a < 10 && a > 0 && Math.round(a * 100) % 100 ? a.toFixed(2) : Math.round(a).toLocaleString('en-US')); };
export const pct = (m: number) => { const p = (m - 1) * 100, a = Math.abs(p); if (a < 0.05) return '0%'; return (p >= 0 ? '+' : '−') + a.toFixed(a < 9.95 ? 1 : 0) + '%'; };
export const pc = (p: number) => (p < 0.005 ? '<1%' : p > 0.995 ? '>99%' : Math.round(p * 100) + '%');
export const fairX = (p: number) => { const v = 1 / Math.max(p, 1e-6); return v > 99 ? '99×+' : v < 10 ? v.toFixed(2) + '×' : Math.round(v) + '×'; };
export const clock = (h: number) => { h = ((h % DAY) + DAY) % DAY; return String(Math.floor(h)).padStart(2, '0') + ':' + String(Math.floor(((h * 60) % 60) / 10) * 10).padStart(2, '0'); };
export const left = (h: number) => { h = Math.max(0, h); const hh = Math.floor(h), mm = Math.floor((h * 60) % 60); return hh ? `${hh}h ${String(mm).padStart(2, '0')}m` : `${mm}m`; };
export const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
export const dayOf = (t: number) => Math.min(6, Math.floor(Math.max(0, t) / DAY));
function rng(seed: number) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

/* ---------- maths ---------- */
/** The IL band: how far the price can move before an LP earning fee yield f falls behind just holding. */
export function band(f: number): [number, number] { f = Math.min(Math.max(f, 0.0001), 0.95); const a = 1 - f, s = Math.sqrt(1 - a * a); return [((1 - s) / a) ** 2, ((1 + s) / a) ** 2]; }

/* ---------- types ---------- */
export type Side = 'hold' | 'break';
export type Ev = { t: number; kind: 'bet' | 'lp'; day: number; side?: Side; amt: number; who: string };
export type Mark = { t: number; kind: 'open' | 'in' | 'out' | 'close'; day: number; txt: string };
export type Scenario = { ticker: string; quote: string; closes: number[]; vols: number[]; fTotal: number; seed: number; created: string; pool: string;
  ratio: number[]; cum: number[]; tot: number; ev: Ev[]; marks: Mark[]; _br?: boolean[] };
export type Read = { p: number; b: number; n: number; out?: boolean; pooled?: boolean; awake: boolean; chips: [string, boolean | number][] };
export type Pots = { H: number; B: number; n: number };
export type DayState = { d: number; lo: number; hi: number; spot: number; avg: number | null; m: number; win: Side; P: Pots; lpTotal: number; multWin: number; inside: boolean };
export type Result = DayState & { mine: number; staked: number; lpMine: number; feeMine: number; team: number };
export type MyBet = { t: number; day: number; side: Side; amt: number };
export type MyLP = { t: number; amt: number; L?: bigint };
export type Toast = { id: number; msg: string; color: string; act?: { label: string; fn: () => void } };
export type Role = 'trader' | 'lp' | 'team';

/* Chain mode (engine/chain.ts) plugs in here: when set, prices, bands, pots and results come from the contracts. */
export interface ChainView {
  t: number; inside: boolean; days: ({ hw: number } | undefined)[]; settled: ({ broke: boolean; avgTick: number; hold: number; brk: number; toLPs: number } | undefined)[];
  claimable: number[]; placing: boolean; err: string; errKey: string; lpBusy: boolean; playing: boolean; live: boolean; fails: number; block: number;
  price(t: number): number; openR(d: number): number; avgR(d: number): number; avg(d: number, t: number): number | null | undefined; pots(d: number, t: number): Pots;
  bet(): Promise<void>; addLP(): Promise<void>; drive(o: { playing?: boolean; speed?: number }): Promise<void>;
  label: string; you: string; drivable: boolean; txs: { what: string; ok: boolean; block: number; hash: string }[]; info: { hook: string; market: string; pool: string };
  /** your liquidity position, read from the PoolManager: value now, its two halves, and what it has earned (swap fees + bet payouts) */
  pos?: { L: bigint; usd: number; usdc: number; tok: number; earned: number } | null;
  /** the launch token's price in USDC now, from the pool's sqrtPrice */
  priceUSD?: number;
  /** your launch-token balance (adding liquidity needs both tokens) */
  tokBal?: number;
  /** the pool's sponsors: perDay goes on Hold at each day's open; balance is what is left to stake */
  sponsors?: { who: string; name: string; perDay: number; balance: number; mine: boolean }[];
  removeLP?(frac: number): Promise<void>;
  /** claim every settled day you won and haven't claimed */
  claimAll?(): Promise<void>;
  claiming?: boolean;
  sponsor?(perDay: number): Promise<string>;
  withdrawSponsor?(): Promise<string>;
}
export let CH: ChainView | null = null;
export const setChain = (c: ChainView | null) => { CH = c; };

/* ---------- scenarios from real data ---------- */
export const SC: Record<string, Scenario> = {};
for (const k in DATA as Record<string, any>) {
  const d = (DATA as Record<string, any>)[k], p0 = d.closes[0]; const cum: number[] = []; let s = 0; for (const v of d.vols) { s += v; cum.push(s); }
  SC[k] = { ...d, ratio: d.closes.map((c: number) => c / p0), cum, tot: s || 1, ev: [], marks: [] };
}
export function priceAt(sc: Scenario, t: number) { if (CH) return CH.price(t); t = Math.max(0, Math.min(H_END, t)); const r = sc.ratio; const i = Math.min(Math.floor(t), r.length - 1), j = Math.min(i + 1, r.length - 1), u = t - Math.floor(t); return r[i] * (1 - u) + r[j] * u; }
export function feeAt(sc: Scenario, t: number) { const i = Math.max(0, Math.min(Math.floor(t), sc.cum.length - 1)); return (sc.fTotal * sc.cum[i]) / sc.tot; }
export const dayFee = (sc: Scenario, d: number) => feeAt(sc, (d + 1) * DAY) - feeAt(sc, d * DAY);
export const open = (sc: Scenario, d: number) => (CH && CH.days[d] ? CH.openR(d) : priceAt(sc, d * DAY));
export function bandOf(sc: Scenario, d: number): [number, number] { if (CH && CH.days[d]) { const w = CH.days[d]!.hw; return [1.0001 ** -w, 1.0001 ** w]; } return band(d === 0 ? DAY1_FEE : Math.max(FLOOR_FEE, dayFee(sc, d - 1))); }
export const moveAt = (sc: Scenario, t: number, d = dayOf(t)) => priceAt(sc, t) / open(sc, d);
/** Geometric average of the day's move over 18:00..min(t,24:00). */
export function avgWin(sc: Scenario, d: number, t: number): number | null {
  if (CH) { const v = CH.avg(d, t); if (v !== undefined) return v; }
  const a = d * DAY + BETS_CLOSE, b = Math.min(t, (d + 1) * DAY); if (b <= a) return null; let s = 0, n = 0; for (let h = a; h <= b + 1e-9; h += 0.25) { s += Math.log(moveAt(sc, h, d)); n++; } return Math.exp(s / n);
}

/* ---------- the Read: what a trader can see now, and how often days like that broke (backtest/read_table.py) ---------- */
export function brokeOn(s: Scenario, d: number): boolean {
  if (CH) { const x = CH.settled[d]; if (x) return x.broke; const [lo, hi] = bandOf(s, d), a = avgWin(s, d, (d + 1) * DAY); return a != null && !(a >= lo && a <= hi); }
  s._br = s._br || []; if (s._br[d] == null) { const [lo, hi] = bandOf(s, d), a = avgWin(s, d, (d + 1) * DAY)!; s._br[d] = !(a >= lo && a <= hi); } return s._br[d];
}
const WHEN = ['First 6 hours', 'Mid-day', 'Afternoon'];
export function readAt(s: Scenario, t: number): Read | null {
  const d = dayOf(t), h = t - d * DAY; if (t >= H_END || h >= BETS_CLOSE) return null;
  const [lo, hi] = bandOf(s, d), m = moveAt(s, t, d), llo = Math.log(lo), lhi = Math.log(hi), now = Math.log(m), w = Math.min(2, Math.floor(h / 6));
  if (m < lo || m > hi) { const [b, n] = READ[w + '|out']; return { p: (b + 0.5) / (n + 1), b, n, out: true, awake: true, chips: [['Outside the band', 1], [WHEN[w], w === 0]] }; }
  const y = d === 0 ? 'launch' : brokeOn(s, d - 1) ? 'broke' : 'held';
  let sw = 0; for (let k = d * DAY; k < d * DAY + Math.floor(h); k++) sw += Math.abs(Math.log(s.ratio[k + 1] / s.ratio[k])); sw /= lhi - llo;
  const edge = Math.max(now / lhi, now / llo), awake = edge >= 0.5 || sw >= 0.25; // same two tests as read_table.py
  let [b, n] = READ[`${w}|${y}|${+awake}`], pooled = false;
  if (n < 8) { b = 0; n = 0; for (const yy of ['launch', 'broke', 'held']) { const c = READ[`${w}|${yy}|${+awake}`]; b += c[0]; n += c[1]; } pooled = true; } // thin cell: pool across yesterday
  return { p: (b + 0.5) / (n + 1), b, n, pooled, awake, chips: [[y === 'launch' ? 'Launch day' : y === 'broke' ? 'Yesterday broke' : 'Yesterday held', y !== 'held'], [edge >= 0.5 ? 'Near the edge' : sw >= 0.25 ? 'Swinging' : 'Calm', awake], [WHEN[w], w === 0]] };
}
export const readTable = READ;

/* ---------- scripted crowd: bets only while inside the band and before 18:00, Break-leaning near the edge ---------- */
const NAMES = ['kai.eth', 'mira', '0xd3…9f', 'degenjoe', 'lena.base', '0x41…c2', 'tomo', 'vex', 'nadia.eth', '0xbe…07', 'ronin', 'juno', 'pixel', '0x9a…13', 'sato', 'ivy.eth'];
function crowd(sc: Scenario): Ev[] { // bots bet on value: each compares (pays x chance) for both sides from the Read, and mostly takes the better one
  const R = rng(sc.seed), ev: Ev[] = [];
  for (let d = 0; d < 7; d++) {
    let H = TEAM_DAY, B = 0;
    for (let h = d * DAY + 0.25; h < d * DAY + BETS_CLOSE; h += 0.25) {
      const r = readAt(sc, h); if (!r || r.out) continue;
      if (R() < (r.awake ? 0.26 : 0.1)) {
        let amt = Math.round(Math.exp(3 + R() * 3.4) / 10) * 10 + 10; if (R() < 0.04) amt = 800 + Math.round(R() * 20) * 100;
        const qB = 1 + ((1 - LP_CUT) * H) / (B + amt), qH = 1 + ((1 - LP_CUT) * B) / (H + amt), isB = R() < (qB * r.p > qH * (1 - r.p) ? 0.8 : 0.2);
        if (isB && B + amt > BREAK_CAP) continue; if (isB) B += amt; else H += amt; ev.push({ t: h, kind: 'bet', day: d, side: isB ? 'break' : 'hold', amt, who: NAMES[Math.floor(R() * NAMES.length)] });
      }
    }
    if (R() < 0.6) ev.push({ t: d * DAY + 2 + R() * 14, kind: 'lp', day: d, amt: Math.round(2 + R() * 18) * 1000, who: NAMES[Math.floor(R() * NAMES.length)] });
  }
  return ev.sort((a, b) => a.t - b.t);
}
/** Real events from the path: leaving and re-entering today's band, bets closing. */
export function marks(sc: Scenario): Mark[] {
  const m: Mark[] = [];
  for (let d = 0; d < 7; d++) {
    const [lo, hi] = bandOf(sc, d); let ins = true;
    m.push({ t: d * DAY, kind: 'open', day: d, txt: `Day ${d + 1} opens. Band ${pct(lo)} to ${pct(hi)}` });
    for (let h = d * DAY + 0.25; h < d * DAY + BETS_CLOSE; h += 0.25) {
      const mv = moveAt(sc, h, d), i = mv >= lo && mv <= hi;
      if (i !== ins) { m.push({ t: h, kind: i ? 'in' : 'out', day: d, txt: i ? `Back inside at ${pct(mv)}. Bets open again` : `Price left the band at ${pct(mv)}. Bets paused` }); ins = i; }
    }
    m.push({ t: d * DAY + BETS_CLOSE, kind: 'close', day: d, txt: `Bets closed. The last 6 hours decide day ${d + 1}` });
  }
  return m;
}
for (const k in SC) { SC[k].ev = crowd(SC[k]); SC[k].marks = marks(SC[k]); }

/* ---------- state ---------- */
export const S = {
  sc: Object.keys(SC)[0], t: 0, playing: true, speed: 1, role: 'trader' as Role, side: 'break' as Side, amt: 50, lpAmt: 1000,
  mine: [] as MyBet[], lps: [] as MyLP[], bal: 1000, res: [] as (Result | undefined)[], shown: new Set<string>(), ended: false,
  sheet: false, info: null as null | 'read' | 'rules' | 'chain', result: false, hover: null as number | null, view: 'today' as 'today' | 'week',
  tip: null as number | null, justBet: 0, land: null as number | null, balBump: 0, toasts: [] as Toast[], flash: 0, wallet: '0x7a…e1',
};
export const sc = () => SC[S.sc];

/* ---------- store: React re-renders on emit (throttled while the replay plays) ---------- */
let version = 0; const subs = new Set<() => void>();
export const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const getVersion = () => version;
export function emit() { version++; subs.forEach(f => f()); }

/* ---------- the day ---------- */
export function pots(d: number, t: number): Pots {
  if (CH) return CH.pots(d, t);
  let H = TEAM_DAY, B = 0; const n = new Set<string>();
  for (const e of sc().ev) { if (e.t > t) break; if (e.kind === 'bet' && e.day === d) { if (e.side === 'hold') H += e.amt; else B += e.amt; n.add(e.who); } }
  for (const b of S.mine) if (b.day === d && b.t <= t) { if (b.side === 'hold') H += b.amt; else B += b.amt; n.add('you'); }
  return { H, B, n: n.size };
}
/** Liquidity in at the day's start earns that day. */
export function myLiq(d: number) { return S.lps.filter(l => l.t <= (CH ? (d + 1) * DAY : d * DAY) + 1e-9).reduce((a, l) => a + l.amt, 0); }
/** The day's state at time t: the verdict if it ended now, pots, payouts. */
export function day(d: number, t: number): DayState {
  const s = sc(), [lo, hi] = bandOf(s, d), tt = Math.min(t, (d + 1) * DAY), spot = moveAt(s, tt, d), avg = avgWin(s, d, tt), m = avg ?? spot;
  const win: Side = m >= lo && m <= hi ? 'hold' : 'break', P = pots(d, tt), Lose = win === 'hold' ? P.B : P.H, Win = win === 'hold' ? P.H : P.B;
  const lpTotal = LP_CUT * Lose, multWin = Win > 0 ? 1 + ((1 - LP_CUT) * Lose) / Win : 1;
  return { d, lo, hi, spot, avg, m, win, P, lpTotal, multWin, inside: spot >= lo && spot <= hi };
}
export function quote(side: Side, amt: number, t: number) { const d = dayOf(t), P = pots(d, t); return side === 'break' ? 1 + ((1 - LP_CUT) * P.H) / (P.B + amt) : 1 + ((1 - LP_CUT) * P.B) / (P.H + amt); }
export function state(t: number): 'open' | 'paused' | 'closed' | 'over' {
  const h = t - dayOf(t) * DAY; if (S.ended) return 'over'; if (h >= BETS_CLOSE) return 'closed'; if (CH) return CH.inside ? 'open' : 'paused';
  return day(dayOf(t), t).inside ? 'open' : 'paused';
}
export function mood() {
  const st = state(S.t), rr = S.ended || st !== 'open' ? null : readAt(sc(), S.t);
  return S.ended ? 'over' : st === 'paused' ? 'out' : st === 'closed' ? 'final' : rr && rr.p >= 0.3 ? 'awake' : 'calm';
}

/* ---------- toasts ---------- */
let tid = 0;
export function toast(msg: string, color: string, key?: string, act?: Toast['act'], ms?: number) {
  if (key) { if (S.shown.has(key)) return; S.shown.add(key); }
  const id = ++tid; S.toasts = [{ id, msg, color, act }, ...S.toasts].slice(0, 2); emit();
  setTimeout(() => closeToast(id), ms || 5200);
}
export function closeToast(id: number) { const n = S.toasts.filter(x => x.id !== id); if (n.length !== S.toasts.length) { S.toasts = n; emit(); } }

let sawOpen = false; // the chain page saw the week still running (so day 7 settling is news, worth its dialog)
const BORN = typeof performance !== 'undefined' ? performance.now() : 0;
/** The settle card (Settle.tsx) plays only for the day that just ended, settling while the page has been open a while. */
const cardWillPlay = (d: number) => d < 6 && d === dayOf(S.t) - 1 && performance.now() - BORN > 4000 && !S.result;
export function settleDay(d: number, quiet: boolean) {
  if (S.res[d]) return; const o = day(d, (d + 1) * DAY); let mine = 0, staked = 0;
  if (CH) { const x = CH.settled[d]!; o.win = x.broke ? 'break' : 'hold'; o.lpTotal = x.toLPs; const W = x.broke ? x.brk : x.hold, L = x.broke ? x.hold : x.brk; o.multWin = W > 0 ? 1 + (L - x.toLPs) / W : 1; o.m = CH.avgR(d); }
  const mult = o.multWin;
  for (const b of S.mine) if (b.day === d) { staked += b.amt; if (b.side === o.win) mine += b.amt * mult; }
  if (CH && CH.claimable[d]) mine = CH.claimable[d]; // unclaimed: the chain's exact figure; claimed already: the pool-style payout above
  const liq = myLiq(d), lpMine = liq ? (o.lpTotal * liq) / (POOL_LIQ + liq) : 0, feeMine = liq * dayFee(sc(), d);
  const team = o.win === 'hold' ? (TEAM_DAY / o.P.H) * (1 - LP_CUT) * o.P.B : -TEAM_DAY;
  S.res[d] = { ...o, mine, staked, lpMine, feeMine, team }; if (!CH) S.bal += mine + lpMine;
  if (!quiet) {
    S.balBump++;
    const you = staked || lpMine ? ` You ${mine + lpMine - staked >= 0 ? 'got' : 'lost'} <b>${fmt$(Math.abs(mine + lpMine - staked))}</b>.` : '';
    if (!cardWillPlay(d)) toast(`Day ${d + 1} ${o.win === 'hold' ? 'held' : 'broke'} at ${pct(o.m)}.${you}`, o.win === 'hold' ? 'var(--hold)' : 'var(--brk)');
    S.land = d;
  }
}

/* ---------- actions ---------- */
export function placeBet() {
  if (CH) { void CH.bet(); return; }
  if (S.amt <= 0 || S.amt > S.bal || state(S.t) !== 'open') return; const d = dayOf(S.t), o = day(d, S.t); if (S.side === 'break' && S.amt > BREAK_CAP - o.P.B) return;
  S.mine.unshift({ t: S.t, day: d, side: S.side, amt: S.amt }); S.bal -= S.amt; S.balBump++; S.justBet = performance.now(); emit();
  setTimeout(emit, 1450); if (S.sheet) setTimeout(() => { S.sheet = false; emit(); }, 700);
}
export function addLP() {
  if (CH) { void CH.addLP(); return; }
  if (S.lpAmt <= 0 || S.lpAmt > S.bal) return; S.lps.push({ t: S.t, amt: S.lpAmt }); S.bal -= S.lpAmt; S.balBump++;
  toast(`Added <b>${fmt$(S.lpAmt)}</b>. It earns from bets from midnight.`, 'var(--text)'); if (S.sheet) setTimeout(() => { S.sheet = false; emit(); }, 500);
}
export const nextKey = () => { const k = Object.keys(SC); return k[(k.indexOf(S.sc) + 1) % k.length]; };
export const nextLabel = () => (CH ? 'See this week’s launches' : `Watch the ${SC[nextKey()].ticker} launch`);
export function goNext() { if (CH) { location.href = '/'; return; } S.sc = nextKey(); restart(openCase()); }
/** The week's result dialog plays once, when day 7 settles while you watch; a later visit shows the score and a See the week link. */
export function weekOver() { S.toasts = []; S.ended = true; S.playing = false; S.view = 'week'; S.result = !CH || sawOpen; emit(); }
export function closeAll() { S.sheet = false; S.info = null; S.result = false; emit(); }

/* ---------- jump-to cases (computed from the real path) ---------- */
function openHours(s: Scenario, d: number) { const [lo, hi] = bandOf(s, d); let n = 0; for (let h = d * DAY; h < d * DAY + BETS_CLOSE; h += 0.25) { const m = moveAt(s, h, d); if (m >= lo && m <= hi) n += 0.25; } return n; }
export function cases(): [string, number][] {
  const s = sc(); let bd = [...Array(7).keys()].find(d => openHours(s, d) >= 6); if (bd == null) bd = 1;
  let ot = bd * DAY + 9; for (let h = bd * DAY + 6; h < bd * DAY + BETS_CLOSE; h += 0.25) { const [lo, hi] = bandOf(s, bd), m = moveAt(s, h, bd); if (m >= lo && m <= hi) { ot = h; break; } }
  const out = s.marks.find(m => m.kind === 'out'), c: [string, number][] = [['Launch, 00:00', 0], [`Day ${bd + 1}, ${clock(ot)} · bets open`, ot]];
  if (out) c.push([`Day ${out.day + 1}, ${clock(out.t)} · bets paused`, out.t + 0.3]);
  c.push([`Day ${bd + 1}, 19:00 · final 6 hours`, bd * DAY + 19], [`Day ${bd + 1}, 23:45 · about to settle`, bd * DAY + 23.75]);
  const brk = [1, 2, 3, 4, 5, 6].find(d => day(d, (d + 1) * DAY).win === 'break');
  if (brk != null) c.push([`Day ${brk + 1}, 23:45 · a wild day settles`, brk * DAY + 23.75]);
  const find = (ok: (r: Read) => boolean, h0: number, h1: number) => { for (let d = 1; d < 7; d++) for (let h = d * DAY + h0; h < d * DAY + h1; h += 0.25) { const r = readAt(s, h); if (r && !r.out && ok(r)) return h; } return null; };
  const aw = find(r => r.awake && r.p >= 0.4, 1, 12), cm = find(r => r.p < 0.05, 6, 12);
  if (aw != null) c.splice(1, 0, [`Day ${dayOf(aw) + 1}, ${clock(aw)} · awake morning`, aw]);
  if (cm != null) c.push([`Day ${dayOf(cm) + 1}, ${clock(cm)} · calm morning`, cm]);
  c.push(['Day 4, 10:00 · mid-week', 3 * DAY + 10], ['Week over', H_END]); return c;
}
export function openCase() { const c = cases(), a = c.find(([l]) => l.includes('awake morning')) || c.find(([l]) => l.includes('bets open')); return a ? a[1] : 0; }

/* ---------- time ---------- */
export function restart(t: number, keep?: boolean) {
  S.toasts = []; t = Math.max(0, Math.min(H_END, t || 0)); S.t = t; S.ended = false; S.res = []; S.tip = null; S.justBet = 0; S.result = false; S.sheet = false; S.info = null;
  if (!CH) {
    if (keep) { S.mine = S.mine.filter(b => b.t <= t); S.lps = S.lps.filter(l => l.t <= t); } else { S.mine = []; S.lps = []; }
    S.bal = 1000 - S.mine.reduce((a, b) => a + b.amt, 0) - S.lps.reduce((a, l) => a + l.amt, 0);
  }
  for (let d = 0; d < 7; d++) if ((d + 1) * DAY <= t && (!CH || CH.settled[d])) settleDay(d, true);
  S.playing = true; if (t < H_END) S.view = 'today';
  if (t >= H_END) weekOver(); emit();
}
let lastEmit = 0;
/** One animation frame of the offline replay. Returns true when the UI should re-render. */
export function frame(dt: number, now: number) {
  if (CH) {
    if (CH.playing !== S.playing) { S.playing = CH.playing; }
    if (CH.live && !CH.settled[6]) sawOpen = true;
    if (!S.ended && S.t !== CH.t) { S.t = CH.t; if (CH.settled[6] && !S.ended) { weekOver(); return; } }
  } else if (S.playing && !S.ended) {
    const prev = S.t; S.t = Math.min(H_END, S.t + dt * HOURS_PER_SEC[S.speed]);
    for (let d = 0; d < 7; d++) if (prev < (d + 1) * DAY && S.t >= (d + 1) * DAY) settleDay(d, false);
    if (S.t >= H_END) { weekOver(); return; }
  }
  if (now - lastEmit > 66) { lastEmit = now; emit(); } // ~15 renders a second; the chart draws every frame on its own
}
export function setPlaying(on: boolean) {
  if (CH) { if (!S.ended) void CH.drive({ playing: on }); return; }
  if (S.ended) { restart(0); return; } S.playing = on; emit();
}
export function setSpeed(v: number) { S.speed = v; if (CH) void CH.drive({ speed: v }); emit(); }
