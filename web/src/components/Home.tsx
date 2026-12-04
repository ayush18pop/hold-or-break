'use client';
/* The home page (design pick A, 29 Nov: the Polymarket-style market grid). One card per live launch: today's question, the
   chance it breaks, what each side pays, and the pot. A card opens the launch page; Hold/Break open it with that side picked.
   Data: the backend's GET /markets (every launch in one read, refreshed every 4 s). */
import { useEffect, useMemo, useState } from 'react';
import { fmt$, pct, pc, left } from '@/engine/model';
import { knownAccount, type ChainConfig } from '@/engine/chain';
import { userMarkets } from '@/engine/launch';
import paths from '@/data/launch-paths.json';
import { Nav } from './Nav';
import { ConnectSheet } from './ConnectSheet';

type Market = {
  which: string; ticker: string; poolId?: string; day: number; hod: number; phase: 'open' | 'paused' | 'closed' | 'over';
  move?: number; weekMove?: number; inside?: boolean; chance?: number | null; hold?: number; brk?: number; payHold?: number; payBreak?: number;
  closesInHours?: number; settlesInHours?: number; lpsPaid: number; results: ('held' | 'broke' | null)[]; priceUSD: number;
};
type Markets = { network: string; launches: Market[] };
type Filter = 'all' | 'awake' | 'closing' | 'settled';

const BASE = (process.env.NEXT_PUBLIC_CONFIG_URL || '').replace(/\/config\/?(\?.*)?$/, '');
const href = (m: Market, side?: 'hold' | 'break') => {
  const q = m.which.startsWith('0x') ? `pool=${m.which}` : `launch=${m.which}`;
  return `/launch?${q}${side ? `&side=${side}` : ''}`;
};
const ORDER = { open: 0, paused: 1, closed: 2, over: 3 } as const;
const awake = (m: Market) => m.phase === 'paused' || (m.chance ?? 0) >= 0.3;
const closing = (m: Market) => m.phase === 'open' && (m.closesInHours ?? 99) < 6;
const moveWord = (r: number) => { const p = (r - 1) * 100; return Math.abs(p) < 0.05 ? 'flat' : `${p > 0 ? 'up' : 'down'} ${Math.abs(p) < 9.95 ? Math.abs(p).toFixed(1) : Math.round(Math.abs(p))}%`; };
const tone = (p: number) => (p >= 0.5 ? 'b' : p <= 0.3 ? 'h' : '');

function Card({ m }: { m: Market }) {
  const held = m.results.filter(r => r === 'held').length, broke = m.results.filter(r => r === 'broke').length;
  if (m.phase === 'over') return (
    <div className="mk">
      <div className="mk-r1"><span className="tok">{m.ticker[0]}</span><div className="mk-q"><b><a className="mk-link" href={href(m)}>{m.ticker}&apos;s launch week is over</a></b><span>{m.weekMove ? `${moveWord(m.weekMove)} since launch` : 'Settled'}</span></div>
        <div className="mk-pc"><b>{held}–{broke}</b><span>held–broke</span></div></div>
      <div className="mk-days">{m.results.map((r, d) => <i key={d} className={r || ''} />)}</div>
      <div className="mk-foot"><span>Settled</span><span>LPs earned {fmt$(m.lpsPaid)}</span></div>
    </div>
  );
  const p = m.chance ?? null, pot = (m.hold ?? 0) + (m.brk ?? 0);
  const sub = `Day ${m.day + 1} of 7 · ${moveWord(m.move ?? 1)} · ${m.phase === 'open' ? `closes in ${left(m.closesInHours ?? 0)}` : m.phase === 'paused' ? 'outside its range' : `settles in ${left(m.settlesInHours ?? 0)}`}`;
  return (
    <div className="mk">
      <div className="mk-r1">
        <span className="tok">{m.ticker[0]}</span>
        <div className="mk-q"><b><a className="mk-link" href={href(m)}>Will {m.ticker} hold today?</a></b><span>{sub}</span></div>
        {p != null ? <div className="mk-pc"><b className={tone(p)}>{pc(p)}</b><span>break</span></div>
          : <div className="mk-pc"><b className={m.inside ? 'h' : 'b'}>{m.inside ? 'In' : 'Out'}</b><span>of range</span></div>}
      </div>
      {p != null && <div className="mk-bar" aria-hidden="true"><i className="h" style={{ flexGrow: Math.max(1 - p, 0.02) }} /><i className="b" style={{ flexGrow: Math.max(p, 0.02) }} /></div>}
      <div className="mk-btns">
        {m.phase === 'open' ? <>
          <a className="mk-b h" href={href(m, 'hold')}>Hold <small>{m.payHold!.toFixed(2)}×</small></a>
          <a className="mk-b k" href={href(m, 'break')}>Break <small>{(m.brk ?? 0) < 1 ? 'be the first' : m.payBreak!.toFixed(2) + '×'}</small></a>
        </> : m.phase === 'paused' ? <span className="mk-b off wide">Bets paused · they reopen if it comes back inside</span>
          : <span className="mk-b off wide">Bets closed · the average till midnight decides</span>}
      </div>
      <div className="mk-foot"><span>{pot >= 1 ? `${fmt$(pot)} in today's pot` : 'No bets yet today'}</span><span>{m.lpsPaid >= 1 ? `LPs earned ${fmt$(m.lpsPaid)}` : `$${m.priceUSD < 0.01 ? m.priceUSD.toPrecision(3) : m.priceUSD.toFixed(4)}`}</span></div>
    </div>
  );
}

function Spark() {
  const closes = (paths as { pump: { closes: number[] } }).pump.closes;
  const pts = closes.filter((_, i) => i % 4 === 0);
  const min = Math.min(...pts), max = Math.max(...pts);
  const w = 640, h = 168;
  const d = pts.map((v, i) => {
    const x = (i / (pts.length - 1)) * w;
    const y = h - 12 - ((v - min) / (max - min)) * (h - 28);
    return `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
  }).join(' ');
  return (
    <figure className="land-stage">
      <svg className="hero-spark" viewBox={`0 0 ${w} ${h}`} role="img" aria-label="PANGEA price across its recorded first week">
        <path d={d} />
      </svg>
      <figcaption>PANGEA’s recorded first week. The simulator plays it.</figcaption>
    </figure>
  );
}

export default function Home() {
  const [data, setData] = useState<Markets | null>(null), [fails, setFails] = useState(0), [filter, setFilter] = useState<Filter>('all');
  const [you, setYou] = useState<string | null>(null), [cfg, setCfg] = useState<ChainConfig | null>(null), [sheet, setSheet] = useState(false);
  const [extra, setExtra] = useState<Market[]>([]);
  useEffect(() => {
    if (!BASE) return; // no game server configured: the page says so and points at the simulator
    let on = true;
    const load = async () => { try { const r = await fetch(`${BASE}/markets`); if (!r.ok) throw new Error(); const j = await r.json(); if (on) { setData(j); setFails(0); } } catch { if (on) setFails(f => f + 1); } };
    void load(); const id = setInterval(load, 4000);
    void knownAccount().then(a => on && setYou(a));
    void fetch(`${BASE}/config`).then(r => r.json()).then(c => on && setCfg(c)).catch(() => {});
    return () => { on = false; clearInterval(id); };
  }, []);
  useEffect(() => {
    if (!cfg || !data) return;
    let on = true;
    const known = new Set((data.launches || []).map(m => (m.poolId || '').toLowerCase()));
    const pull = () => userMarkets(cfg, known).then(rows => { if (on) setExtra(rows); }).catch(() => {});
    void pull();
    const id = setInterval(pull, 8000);
    return () => { on = false; clearInterval(id); };
  }, [cfg, data]);
  const list = useMemo(() => {
    const seen = new Set((data?.launches || []).map(m => (m.poolId || '').toLowerCase()));
    const more = extra.filter(m => !seen.has((m.poolId || m.which).toLowerCase()));
    return [...(data?.launches || []), ...more].sort((a, b) => ORDER[a.phase] - ORDER[b.phase] || Number(b.which.startsWith('0x')) - Number(a.which.startsWith('0x')) || (b.chance ?? 0) - (a.chance ?? 0));
  }, [data, extra]);
  const counts = { all: list.length, awake: list.filter(awake).length, closing: list.filter(closing).length, settled: list.filter(m => m.phase === 'over').length };
  const shown = list.filter(m => filter === 'all' || (filter === 'awake' ? awake(m) : filter === 'closing' ? closing(m) : m.phase === 'over'));
  const live = list.filter(m => m.phase !== 'over').length, potToday = list.reduce((a, m) => a + (m.hold ?? 0) + (m.brk ?? 0), 0), lps = list.reduce((a, m) => a + m.lpsPaid, 0);
  return (
    <div className="home wrap">
      <Nav active="markets" you={you} onConnect={() => setSheet(true)} />
      <section className="land">
        <div className="land-copy">
          <p className="land-kicker">Seven days. One band a day.</p>
          <h1>Will the price hold, or break?</h1>
          <p>Bet the day. The losing side pays the winners, and 30% pays the people in the pool.</p>
          <div className="land-acts">
            <a className="cta n" href="/sim">Play the simulator</a>
            <a className="land-ghost" href="/new">Initialize a pool</a>
          </div>
          {data && (live > 0 || potToday >= 1000 || lps >= 1000) && <div className="hm-stats">
            {live > 0 && <div><b className="num">{live}</b><span>live</span></div>}
            {potToday >= 1000 && <div><b className="num">{fmt$(potToday)}</b><span>bet today</span></div>}
            {lps >= 1000 && <div><b className="num">{fmt$(lps)}</b><span>paid to LPs</span></div>}
          </div>}
        </div>
        <Spark />
      </section>
      {data && list.length > 1 && <nav className="hm-chips" aria-label="Filter launches">
        {(['all', 'awake', 'closing', 'settled'] as Filter[]).filter(f => f === 'all' || counts[f] > 0).map(f => (
          <button key={f} aria-pressed={filter === f} onClick={() => setFilter(f)}>{f === 'all' ? `All ${counts.all}` : f === 'awake' ? `Awake ${counts.awake}` : f === 'closing' ? `Closing soon ${counts.closing}` : `Settled ${counts.settled}`}</button>
        ))}
      </nav>}
      {!data ? (!BASE || fails >= 2) ? <div className="hm-off"><b>Live launches are offline right now.</b><span>{BASE ? 'The game server isn’t answering. We keep trying.' : 'This build has no game server.'} You can still play a recorded week.</span><a className="cta n" href="/sim">Play the simulator</a></div>
          : <p className="hm-wait">Loading the launches…</p>
        : <div className="hm-grid">{shown.map(m => <Card key={m.which} m={m} />)}</div>}
      <ConnectSheet open={sheet} cfg={cfg} onClose={() => setSheet(false)} onConnected={a => { setYou(a); setSheet(false); }} />
      <section className="hm-how" aria-label="How it works">
        <div><b>1 · Pick a side.</b> <span className="sideH">Hold</span>: the price stays inside today&apos;s range. <span className="sideB">Break</span>: it leaves.</div>
        <div><b>2 · Bet before 18:00.</b> Bets pause while the price is outside the range.</div>
        <div><b>3 · 18:00–24:00 decides.</b> The average price settles it. Winners split the losing side; 30% goes to LPs.</div>
      </section>
    </div>
  );
}
