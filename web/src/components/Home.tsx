'use client';
/* The landing page. Hero (what the game is, the live numbers), this week's launches as cards (design/options:
   Polymarket-style grid), how a day works. Data: the game server's GET /markets, refreshed every 4 s. */
import { useEffect, useMemo, useState } from 'react';
import { fmt$, pc, left } from '@/engine/model';
import type { ChainConfig } from '@/engine/chain';
import { userMarkets } from '@/engine/launch';
import { bootAccount } from '@/engine/session';
import paths from '@/data/launch-paths.json';
import { Nav } from './Nav';
import { ConnectSheet } from './ConnectSheet';

type Market = {
  which: string; ticker: string; poolId?: string; day: number; hod: number; phase: 'open' | 'paused' | 'closed' | 'over';
  move?: number; weekMove?: number; inside?: boolean; chance?: number | null; hold?: number; brk?: number; payHold?: number; payBreak?: number;
  closesInHours?: number; settlesInHours?: number; lpsPaid: number; results: ('held' | 'broke' | null)[]; priceUSD: number;
};
type Markets = { network: string; launches: Market[] };
type Filter = 'all' | 'open' | 'settled';

const BASE = (process.env.NEXT_PUBLIC_CONFIG_URL || '').replace(/\/config\/?(\?.*)?$/, '');
const href = (m: Market, side?: 'hold' | 'break') => {
  const q = m.which.startsWith('0x') ? `pool=${m.which}` : `launch=${m.which}`;
  return `/launch?${q}${side ? `&side=${side}` : ''}`;
};
const ORDER = { open: 0, paused: 1, closed: 2, over: 3 } as const;
const moveWord = (r: number) => { const p = (r - 1) * 100; return Math.abs(p) < 0.05 ? 'flat' : `${p > 0 ? 'up' : 'down'} ${Math.abs(p) < 9.95 ? Math.abs(p).toFixed(1) : Math.round(Math.abs(p))}%`; };
const price = (p: number) => (p < 0.01 ? `$${p.toPrecision(3)}` : `$${p.toFixed(4)}`);

function Card({ m }: { m: Market }) {
  if (m.phase === 'over') {
    const held = m.results.filter(r => r === 'held').length, broke = m.results.filter(r => r === 'broke').length;
    return (
      <article className="hx-card is-over">
        <header><span className="hx-tok">{m.ticker[0]}</span><div><h3><a href={href(m)}>{m.ticker} week over</a></h3><p>{m.weekMove ? `${moveWord(m.weekMove)} since launch` : 'Settled'}</p></div></header>
        <div className="hx-days" aria-label={`${held} held, ${broke} broke`}>{m.results.map((r, d) => <i key={d} className={r || ''} />)}</div>
        <footer><span>{held} held · {broke} broke</span><span>LPs earned {fmt$(m.lpsPaid)}</span></footer>
      </article>
    );
  }
  const p = m.chance ?? null, pot = (m.hold ?? 0) + (m.brk ?? 0);
  const status = m.phase === 'open' ? `Closes in ${left(m.closesInHours ?? 0)}` : m.phase === 'paused' ? 'Outside its band' : `Settles in ${left(m.settlesInHours ?? 0)}`;
  return (
    <article className="hx-card">
      <header>
        <span className="hx-tok">{m.ticker[0]}</span>
        <div><h3><a href={href(m)}>Will {m.ticker} hold today?</a></h3><p>Day {m.day + 1} of 7 · {moveWord(m.move ?? 1)} · {status}</p></div>
      </header>
      <div className="hx-chance">
        {p != null ? <><b className={p >= 0.5 ? 'b' : p <= 0.3 ? 'h' : ''}>{pc(p)}</b><span>chance it breaks</span></>
          : <><b className={m.inside ? 'h' : 'b'}>{m.inside ? 'In' : 'Out'}</b><span>of its band</span></>}
      </div>
      {p != null && <div className="hx-bar" aria-hidden="true"><i className="h" style={{ flexGrow: Math.max(1 - p, 0.02) }} /><i className="b" style={{ flexGrow: Math.max(p, 0.02) }} /></div>}
      {m.phase === 'open' ? (
        <div className="hx-sides">
          <a className="hx-side h" href={href(m, 'hold')}><span>Hold</span><small>{m.payHold!.toFixed(2)}×</small></a>
          <a className="hx-side b" href={href(m, 'break')}><span>Break</span><small>{(m.brk ?? 0) < 1 ? 'be first' : m.payBreak!.toFixed(2) + '×'}</small></a>
        </div>
      ) : (
        <p className="hx-paused">{m.phase === 'paused' ? 'Bets pause outside the band and reopen when it returns.' : 'Bets closed. The average from 18:00 decides.'}</p>
      )}
      <footer><span>{pot >= 1 ? `${fmt$(pot)} in today’s pot` : 'No bets yet today'}</span><span>{price(m.priceUSD)}</span></footer>
    </article>
  );
}

function Spark() {
  const closes = (paths as { pump: { closes: number[] } }).pump.closes;
  const pts = closes.filter((_, i) => i % 4 === 0);
  const min = Math.min(...pts), max = Math.max(...pts);
  const w = 640, h = 180;
  const d = pts.map((v, i) => `${i ? 'L' : 'M'}${((i / (pts.length - 1)) * w).toFixed(1)} ${(h - 14 - ((v - min) / (max - min)) * (h - 36)).toFixed(1)}`).join(' ');
  return (
    <figure className="hx-spark">
      <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label="PANGEA’s price across its recorded first week"><path d={d} /></svg>
      <figcaption><b>PANGEA, recorded week one</b><span>The simulator plays it through, one day at a time.</span></figcaption>
    </figure>
  );
}

export default function Home() {
  const [data, setData] = useState<Markets | null>(null), [fails, setFails] = useState(0), [filter, setFilter] = useState<Filter>('all');
  const [cfg, setCfg] = useState<ChainConfig | null>(null), [sheet, setSheet] = useState(false);
  const [extra, setExtra] = useState<Market[]>([]);

  useEffect(() => {
    void bootAccount();
    if (!BASE) return;
    let on = true;
    const load = async () => { try { const r = await fetch(`${BASE}/markets`); if (!r.ok) throw new Error(); const j = await r.json(); if (on) { setData(j); setFails(0); } } catch { if (on) setFails(f => f + 1); } };
    void load(); const id = setInterval(load, 4000);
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
    return [...(data?.launches || []), ...more].sort((a, b) => ORDER[a.phase] - ORDER[b.phase] || (b.chance ?? 0) - (a.chance ?? 0));
  }, [data, extra]);
  const isOpen = (m: Market) => m.phase === 'open' || m.phase === 'paused';
  const counts = { all: list.length, open: list.filter(isOpen).length, settled: list.filter(m => m.phase === 'over').length };
  const shown = list.filter(m => filter === 'all' || (filter === 'open' ? isOpen(m) : m.phase === 'over'));
  const live = list.filter(m => m.phase !== 'over').length;
  const potToday = list.reduce((a, m) => a + (m.hold ?? 0) + (m.brk ?? 0), 0);
  const lps = list.reduce((a, m) => a + m.lpsPaid, 0);
  const offline = !BASE || fails >= 2;

  return (
    <div className="hx-page">
      <Nav active="markets" onConnect={() => setSheet(true)} />

      <section className="hx-hero">
        <div className="hx-hero-copy">
          <p className="hx-eyebrow">A 7-day launch game on Unichain Sepolia</p>
          <h1>Will the price hold, or break?</h1>
          <p className="hx-lede">Each day, bet whether a new token’s price stays inside its band. The losing side pays the winners, and 30% goes to the people who fund the pool.</p>
          <div className="hx-actions">
            <a className="hx-cta" href="#markets">See this week’s launches</a>
            <a className="hx-secondary" href="/new">Launch a coin</a>
            <a className="hx-text" href="/sim">Try the simulator</a>
          </div>
          {data && (live > 0 || potToday >= 1000 || lps >= 1000) && (
            <dl className="hx-stats">
              {live > 0 && <div><dt>Live launches</dt><dd>{live}</dd></div>}
              {potToday >= 1000 && <div><dt>Bet today</dt><dd>{fmt$(potToday)}</dd></div>}
              {lps >= 1000 && <div><dt>Paid to LPs</dt><dd>{fmt$(lps)}</dd></div>}
            </dl>
          )}
        </div>
        <Spark />
      </section>

      <section id="markets" className="hx-markets" aria-label="This week’s launches">
        <div className="hx-markets-h">
          <div>
            <h2>This week’s launches</h2>
            <p>Pick a day, pick a side, bet before 18:00.</p>
          </div>
          {data && list.length > 1 && (
            <div className="hx-filters" role="group" aria-label="Filter launches">
              {(['all', 'open', 'settled'] as Filter[]).filter(f => f === 'all' || counts[f] > 0).map(f => (
                <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}>
                  {f === 'all' ? 'All' : f === 'open' ? 'Open' : 'Settled'} <span>{counts[f]}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {!data && offline && (
          <div className="hx-offline">
            <b>Live launches are offline right now.</b>
            <p>{BASE ? 'The game server isn’t answering. We keep trying.' : 'This build has no game server connected.'} A recorded week still plays in the simulator.</p>
            <a className="hx-cta" href="/sim">Open the simulator</a>
          </div>
        )}
        {!data && !offline && <p className="hx-muted">Loading the launches…</p>}
        {data && shown.length === 0 && <p className="hx-muted">No launches match this filter.</p>}
        {data && shown.length > 0 && <div className="hx-grid">{shown.map(m => <Card key={m.which} m={m} />)}</div>}
      </section>

      <section className="hx-how" aria-label="How a day works">
        <div><span>1</span><h3>Pick a side</h3><p><b className="h">Hold</b> if the price stays inside today’s band. <b className="b">Break</b> if it leaves.</p></div>
        <div><span>2</span><h3>Bet before 18:00</h3><p>Bets pause while the price is outside the band, and reopen when it comes back.</p></div>
        <div><span>3</span><h3>Watch 18:00 to midnight</h3><p>The average price decides. Winners split the losing side; 30% goes to the pool’s LPs.</p></div>
      </section>

      <footer className="hx-foot">
        <span>Hold or Break · test network, no real money</span>
        <span>Unichain Sepolia</span>
      </footer>

      <ConnectSheet open={sheet} cfg={cfg} onClose={() => setSheet(false)} onConnected={() => setSheet(false)} />
    </div>
  );
}
