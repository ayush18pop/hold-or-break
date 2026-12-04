'use client';
/* The landing page (design/DESIGN-v7.md, S1 pick B): the copy on the left, the most awake live market on the right as a
   small match centre, a rail of every market's score, then the cards. With no game server (or every week over) the
   right side plays one recorded launch day once instead (pick C), with Replay. Data: GET /markets every 4 s; today's
   price paths from the chain's Swap logs (engine/paths.ts), so the backend is unchanged. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { fmt$, pc, left, SC, bandOf, moveAt, DAY } from '@/engine/model';
import type { ChainConfig } from '@/engine/chain';
import { userMarkets } from '@/engine/launch';
import { dayPaths, type DayPath } from '@/engine/paths';
import { shown as above } from '@/engine/floors';
import { bootAccount } from '@/engine/session';
import { Nav } from './Nav';
import { ConnectSheet } from './ConnectSheet';
import { MarketCard, Chance, Sides, BandBar, marketHref, statusLine, type Market } from './MarketCard';
import { BandSpark, Num, Ring, Sky, TokenAvatar } from './ui';

type Markets = { network: string; launches: Market[] };
type Filter = 'all' | 'open' | 'settled';

const BASE = (process.env.NEXT_PUBLIC_CONFIG_URL || '').replace(/\/config\/?(\?.*)?$/, '');
const ORDER = { open: 0, paused: 1, closed: 2, over: 3 } as const;
const key = (m: Market) => (m.poolId || m.which).toLowerCase();

/** Adds `in` once the element scrolls into view, so a drawing plays once when it is seen, never on a loop. */
function useSeen<T extends HTMLElement>() {
  const ref = useRef<T>(null), [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current; if (!el || seen) return;
    const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { setSeen(true); io.disconnect(); } }, { threshold: 0.35 });
    io.observe(el); return () => io.disconnect();
  }, [seen]);
  return [ref, seen] as const;
}

/* ---------- hero, live: the most awake market as a small match centre ---------- */
function HeroMarket({ m, path }: { m: Market; path?: DayPath }) {
  return (
    <figure className="hero-m glass">
      <header>
        <TokenAvatar ticker={m.ticker} size={44} />
        <div>
          <span className="live-tag"><i />Live now</span>
          <h2><a href={marketHref(m)}>Will {m.ticker} hold today?</a></h2>
          <p>{m.phase === 'open' && <Ring frac={(m.closesInHours ?? 0) / 18} warn={(m.closesInHours ?? 0) < 0.8} />}Day {Math.min(7, m.day + 1)} of 7 · {statusLine(m)}</p>
        </div>
        <div className="hero-ch"><Chance m={m} big /></div>
      </header>
      {path ? <BandSpark pts={path.pts} lo={path.lo} hi={path.hi} height={200} axis /> : <div className="bspark ghost" style={{ height: 200 }} />}
      {m.phase === 'open' ? <Sides m={m} /> : m.phase === 'paused' ? <BandBar m={m} path={path} />
        : <a className="hero-open" href={marketHref(m)}>Bets closed · the 18:00–24:00 average decides in <span className="num">{left(m.settlesInHours ?? 0)}</span><b>Watch it settle →</b></a>}
    </figure>
  );
}

/* ---------- hero, offline: one recorded day of PANGEA, played once ---------- */
function sceneDay() {
  const s = SC.pump; if (!s) return null;
  for (let d = 1; d < 7; d++) {
    const [lo, hi] = bandOf(s, d), pts: [number, number][] = [];
    for (let h = 0; h <= 24; h += 0.25) pts.push([h, moveAt(s, d * DAY + Math.min(h, 23.99), d)]);
    if (pts.some(([, v]) => v < lo || v > hi) && pts.every(([, v]) => v > lo * lo && v < hi * hi)) return { d, pts, lo, hi };
  }
  return null;
}
function HeroScene({ why }: { why: string }) {
  const sc = useMemo(sceneDay, []), [n, setN] = useState(0), [ref, seen] = useSeen<HTMLElement>();
  if (!sc) return null;
  const broke = sc.pts.some(([h, v]) => h >= 18 && (v < sc.lo || v > sc.hi));
  return (
    <figure className="hero-m glass scene" ref={ref}>
      <header>
        <TokenAvatar ticker="PANGEA" size={44} />
        <div><span className="live-tag off">Recorded</span><h2>PANGEA, day {sc.d + 1} of its launch week</h2><p>{why}</p></div>
      </header>
      <div className="scene-chart">
        {seen && <BandSpark key={n} pts={sc.pts} lo={sc.lo} hi={sc.hi} height={200} axis draw label={`PANGEA day ${sc.d + 1}: the price left its band`} />}
        {seen && <span key={'s' + n} className={`stamp7 ${broke ? 'b' : 'h'}`}>{broke ? 'Broke' : 'Held'}</span>}
      </div>
      <footer className="scene-f"><span>{broke ? 'Break bettors won this day. 30% of the Hold side went to the pool’s LPs.' : 'Hold bettors won this day. 30% of the Break side went to the pool’s LPs.'}</span><button type="button" className="btn-q" onClick={() => setN(k => k + 1)}>Replay</button><a className="btn-q" href="/sim">Play the week</a></footer>
    </figure>
  );
}

/* ---------- the live rail: every market's score, Cricbuzz-style ---------- */
function Rail({ list }: { list: Market[] }) {
  if (list.length < 2) return null;
  return (
    <nav className="rail7" aria-label="Every market now">
      {list.map(m => (
        <a key={m.which} href={marketHref(m)} className="chip7">
          <TokenAvatar ticker={m.ticker} size={22} /><b>{m.ticker}</b>
          {m.phase === 'over' ? <span className="mut">week over</span> : <>
            <span className="mut num">D{Math.min(7, m.day + 1)}</span>
            {m.phase === 'open' && m.chance != null ? <span className={`num ${m.chance >= 0.5 ? 'b' : m.chance <= 0.3 ? 'h' : ''}`}><Num value={Math.round(m.chance * 100)} text={pc(m.chance)} /></span>
              : m.phase === 'paused' ? <span className="b">out</span>
              : m.phase === 'closed' ? <span className={m.inside !== false ? 'h' : 'b'}>{m.inside !== false ? 'holding' : 'breaking'}</span> : null}
            <span className="mut num">{m.phase === 'open' ? left(m.closesInHours ?? 0) : m.phase === 'closed' ? left(m.settlesInHours ?? 0) : ''}</span>
          </>}
        </a>
      ))}
    </nav>
  );
}

/* ---------- how a day works: three small drawings that draw once when seen ---------- */
function How() {
  const [ref, seen] = useSeen<HTMLElement>();
  return (
    <section ref={ref} className={`how7${seen ? ' in' : ''}`} aria-label="How a day works">
      <div className="glass">
        <svg viewBox="0 0 120 56" aria-hidden="true"><rect x="2" y="16" width="116" height="24" rx="4" className="hz" /><path d="M2 30 C20 22 32 36 46 28 S74 20 86 30 S108 36 118 26" className="dl" /></svg>
        <h3>Pick a side</h3><p><b className="h">Hold</b> if the price stays inside today’s band. <b className="b">Break</b> if it leaves.</p>
      </div>
      <div className="glass">
        <svg viewBox="0 0 120 56" aria-hidden="true"><circle cx="60" cy="28" r="22" className="ck" /><path d="M60 28 V12 M60 28 L44 28" className="dl" /><circle cx="60" cy="28" r="2.5" className="dot" /></svg>
        <h3>Bet before 18:00</h3><p>Bets pause while the price is outside the band, and reopen when it comes back.</p>
      </div>
      <div className="glass">
        <svg viewBox="0 0 120 56" aria-hidden="true"><rect x="2" y="22" width="116" height="12" rx="6" className="tr" /><rect x="2" y="22" width="81" height="12" rx="6" className="sp70" /><rect x="85" y="22" width="33" height="12" rx="6" className="sp30" /></svg>
        <h3>18:00 to midnight decides</h3><p>The average price settles it. Winners split 70% of the losing side; 30% goes to the pool’s LPs.</p>
      </div>
    </section>
  );
}

export default function Home() {
  const [data, setData] = useState<Markets | null>(null), [fails, setFails] = useState(0), [filter, setFilter] = useState<Filter>('all');
  const [cfg, setCfg] = useState<ChainConfig | null>(null), [sheet, setSheet] = useState(false);
  const [extra, setExtra] = useState<Market[]>([]), [paths, setPaths] = useState<Record<string, DayPath>>({});

  useEffect(() => {
    void bootAccount();
    if (!BASE) return;
    let on = true;
    const load = async () => { try { const r = await fetch(`${BASE}/markets`); if (!r.ok) throw new Error(); const j = await r.json(); if (on) { setData(j); setFails(0); } } catch { if (on) setFails(f => f + 1); } };
    void load(); const id = setInterval(load, 4000);
    const back = () => { if (document.visibilityState === 'visible') void load(); };
    document.addEventListener('visibilitychange', back);
    void fetch(`${BASE}/config`).then(r => r.json()).then(c => on && setCfg(c)).catch(() => {});
    return () => { on = false; clearInterval(id); document.removeEventListener('visibilitychange', back); };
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
    const more = extra.filter(m => !seen.has(key(m)));
    return [...(data?.launches || []), ...more].sort((a, b) => ORDER[a.phase] - ORDER[b.phase] || (b.chance ?? 0) - (a.chance ?? 0));
  }, [data, extra]);

  // today's paths, read again with each /markets read (only new blocks are fetched)
  const busy = useRef(false);
  useEffect(() => {
    if (!cfg || busy.current) return;
    const items = list.filter(m => m.poolId && m.phase !== 'over').map(m => ({ id: m.poolId!, day: m.day, hod: m.hod }));
    if (!items.length) return;
    busy.current = true;
    dayPaths(cfg, items).then(p => setPaths(old => { const o: Record<string, DayPath> = { ...old }; for (const [k, v] of Object.entries(p)) o[k.toLowerCase()] = v; return o; }))
      .catch(() => {}).finally(() => { busy.current = false; });
  }, [cfg, list]);

  const isOpen = (m: Market) => m.phase === 'open' || m.phase === 'paused';
  const counts = { all: list.length, open: list.filter(isOpen).length, settled: list.filter(m => m.phase === 'over').length };
  const visible = list.filter(m => filter === 'all' || (filter === 'open' ? isOpen(m) : m.phase === 'over'));
  const live = list.filter(m => m.phase !== 'over');
  const potToday = list.reduce((a, m) => a + (m.hold ?? 0) + (m.brk ?? 0), 0);
  const lps = list.reduce((a, m) => a + m.lpsPaid, 0);
  const offline = !BASE || fails >= 2;
  const top = live[0];
  // the page's light follows the top market: calm, awake (a real chance of breaking), out of its band, the deciding hours, or over
  const mood = !top ? (data ? 'over' : 'calm') : top.phase === 'paused' ? 'out' : top.phase === 'closed' ? 'final' : (top.chance ?? 0) >= 0.3 ? 'awake' : 'calm';
  useEffect(() => { document.documentElement.dataset.mood = mood; }, [mood]);
  const filters = (['all', 'open', 'settled'] as Filter[]).filter(f => f === 'all' || counts[f] > 0);

  return (
    <div className="hx-page v7">
      <Sky />
      <Nav active="markets" onConnect={() => setSheet(true)} net={data?.network} />

      <section className="hero7">
        <div className="hero-copy">
          <p className="eyebrow">A 7-day launch game on Unichain</p>
          <h1>Will the price <span className="h">hold</span>, or <span className="b">break</span>?</h1>
          <p className="lede"><span className="lg7">Each day, bet whether a new token’s price stays inside its band. The losing side pays the winners, and 30% goes to the people who fund the pool.</span><span className="sh7">Bet whether a new token stays in its band today. Losers pay winners and LPs.</span></p>
          <div className="hero-act">
            <a className="btn-p" href="#markets">See this week’s launches</a>
            <a className="btn-t" href="/new">Launch a coin</a>
            <a className="btn-t" href="/sim">Try the simulator</a>
          </div>
          {data && (live.length > 0 || above('heroUSD', potToday) || above('heroUSD', lps)) && (
            <dl className="stats7">
              {live.length > 0 && <div><dt>Live launches</dt><dd className="num">{live.length}</dd></div>}
              {above('heroUSD', potToday) && <div><dt>Bet today</dt><dd className="num"><Num value={Math.round(potToday)} text={fmt$(potToday)} /></dd></div>}
              {above('heroUSD', lps) && <div><dt>Paid to LPs</dt><dd className="num"><Num value={Math.round(lps)} text={fmt$(lps)} /></dd></div>}
            </dl>
          )}
        </div>
        {top && !offline ? <HeroMarket m={top} path={top.poolId ? paths[top.poolId.toLowerCase()] : undefined} />
          : data && !offline ? <HeroScene why="Every launch this week is over. Here is how a day plays out." />
          : offline ? <HeroScene why="Live launches are offline. Here is how a day plays out." />
          : <div className="hero-m glass ghost" aria-hidden="true" />}
      </section>

      {data && !offline && <Rail list={list} />}

      <section id="markets" className="mk7" aria-label="This week’s launches">
        <div className="mk7-h">
          <div><h2>This week’s launches</h2><p>Pick a day, pick a side, bet before 18:00.</p></div>
          {data && list.length > 1 && filters.length > 1 && (
            <div className="seg7" role="group" aria-label="Filter launches" style={{ ['--i' as string]: filters.indexOf(filter), ['--n' as string]: filters.length }}>
              <i aria-hidden="true" />
              {filters.map(f => (
                <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}>
                  {f === 'all' ? 'All' : f === 'open' ? 'Open' : 'Settled'} <span className="num">{counts[f]}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {!data && offline && (
          <div className="off7 glass">
            <div><b>A recorded week plays in the simulator.</b><p>{BASE ? 'The game server isn’t answering; this page keeps trying.' : 'This build has no game server connected.'}</p></div>
            <a className="btn-p" href="/sim">Open the simulator</a>
          </div>
        )}
        {!data && !offline && <div className="grid7">{[0, 1, 2].map(i => <div key={i} className="mc7 ghost" />)}</div>}
        {data && visible.length > 0 && <div className="grid7">{visible.map((m, i) => <div key={m.which} className="rise" style={{ animationDelay: `${Math.min(i, 6) * 40}ms` }}><MarketCard m={m} path={m.poolId ? paths[m.poolId.toLowerCase()] : undefined} /></div>)}</div>}
      </section>

      <How />

      <footer className="foot7">
        <span>Hold or Break · a test network, no real money</span>
        <a href="/sim">Simulator</a><a href="/new">Launch a coin</a>
      </footer>

      <ConnectSheet open={sheet} cfg={cfg} onClose={() => setSheet(false)} onConnected={() => setSheet(false)} />
    </div>
  );
}
