'use client';
/* A market card (design/DESIGN-v7.md, S2 pick B): the chance it breaks is the one big number, beside today's price inside
   its band. Open: Hold and Break with what each pays. Paused: how far past the edge the price is. Closed: what wins if it
   ended now. Week over: the seven days as a result strip. Only the title is a link, so the side buttons are real targets. */
import { fmt$, pc, left } from '@/engine/model';
import { shown } from '@/engine/floors';
import type { DayPath } from '@/engine/paths';
import { BandSpark, Num, Ring, TokenAvatar } from './ui';

export type Market = {
  which: string; ticker: string; poolId?: string; day: number; hod: number; phase: 'open' | 'paused' | 'closed' | 'over';
  move?: number; weekMove?: number; inside?: boolean; chance?: number | null; hold?: number; brk?: number; payHold?: number; payBreak?: number;
  closesInHours?: number; settlesInHours?: number; lpsPaid: number; results: ('held' | 'broke' | null)[]; priceUSD: number;
};

export const marketHref = (m: Market, side?: 'hold' | 'break') => {
  const q = m.which.startsWith('0x') ? `pool=${m.which}` : `launch=${m.which}`;
  return `/launch?${q}${side ? `&side=${side}` : ''}`;
};
export const moveWord = (r: number) => { const p = (r - 1) * 100; return Math.abs(p) < 0.05 ? 'flat' : `${p > 0 ? 'up' : 'down'} ${Math.abs(p) < 9.95 ? Math.abs(p).toFixed(1) : Math.round(Math.abs(p))}%`; };
export const priceTxt = (p: number) => (p < 0.01 ? `$${p.toPrecision(3)}` : `$${p.toFixed(4)}`);
const sgn = (v: number) => { const p = (v - 1) * 100, a = Math.abs(p); return (p >= 0 ? '+' : '−') + a.toFixed(a < 9.95 ? 1 : 0) + '%'; };

export function statusLine(m: Market) {
  return m.phase === 'open' ? <>closes in <span className="num">{left(m.closesInHours ?? 0)}</span></>
    : m.phase === 'paused' ? <>outside its band</>
    : m.phase === 'closed' ? <>settles in <span className="num">{left(m.settlesInHours ?? 0)}</span></>
    : <>week over</>;
}

/** The chance as one number, or what stands in for it when there is no chance to show. */
export function Chance({ m, big }: { m: Market; big?: boolean }) {
  const cls = big ? 'ch big' : 'ch';
  if (m.phase === 'paused') return <><b className={`${cls} b`}>Out</b><small>of its band</small></>;
  if (m.phase === 'closed') { const h = m.inside !== false; return <><b className={`${cls} ${h ? 'h' : 'b'}`}>{h ? 'Hold' : 'Break'}</b><small>if it ended now</small></>; }
  if (m.chance == null) { const h = m.inside !== false; return <><b className={`${cls} ${h ? 'h' : 'b'}`}>{h ? 'In' : 'Out'}</b><small>of its band</small></>; }
  const p = m.chance;
  return <><b className={`${cls} num ${p >= 0.5 ? 'b' : p <= 0.3 ? 'h' : ''}`}><Num value={Math.round(p * 100)} text={pc(p)} /></b><small>chance it breaks</small></>;
}

export function Sides({ m, preview }: { m: Market; preview?: boolean }) {
  const brk = m.brk ?? 0;
  const ph = (m.payHold ?? 1).toFixed(2) + '×', pb = brk < 1 ? 'be first' : (m.payBreak ?? 1).toFixed(2) + '×';
  if (preview) return <div className="sides7"><span className="sd7 h">Hold<em className="num">{ph}</em></span><span className="sd7 b">Break<em className="num">{pb}</em></span></div>;
  return (
    <div className="sides7">
      <a className="sd7 h" href={marketHref(m, 'hold')}>Hold<em className="num">{ph}</em></a>
      <a className="sd7 b" href={marketHref(m, 'break')}>Break<em className="num">{pb}</em></a>
    </div>
  );
}

/** Where the price sits against the band, as a bar: the band in green, the price as a dot. */
export function BandBar({ m, path }: { m: Market; path?: DayPath }) {
  const v = m.move ?? 1, lo = path?.lo, hi = path?.hi;
  if (!lo || !hi) return <div className="outb"><p><b>Outside its band.</b> Bets reopen when the price is back inside.</p></div>;
  const L = Math.log, a = L(lo) * 1.7, z = L(hi) * 1.7, f = (x: number) => Math.max(3, Math.min(97, ((L(x) - a) / (z - a)) * 100));
  const past = v > hi ? v / hi : v < lo ? lo / v : 1;
  return (
    <div className="outb">
      <div className="bb" aria-hidden="true"><i style={{ left: `${f(lo)}%`, width: `${f(hi) - f(lo)}%` }} /><u style={{ left: `${f(v)}%` }} /></div>
      <div className="bbk num"><span>{sgn(lo)}</span><b className="b">{sgn(past).replace('+', '')} past the edge</b><span>{sgn(hi)}</span></div>
      <p><b>Outside its band.</b> Bets reopen when the price is back inside.</p>
    </div>
  );
}

export function OverCard({ m }: { m: Market }) {
  const held = m.results.filter(r => r === 'held').length, broke = m.results.filter(r => r === 'broke').length;
  return (
    <article className="mc7 lift">
      <header><TokenAvatar ticker={m.ticker} /><div><h3><a href={marketHref(m)}>{m.ticker}’s week is over</a></h3><p>{m.weekMove ? `${moveWord(m.weekMove)} since launch` : 'Settled'}</p></div>
        {held + broke > 0 && <span className="score7 num">{held}–{broke}</span>}</header>
      <div className="wk7" aria-label={`${held} held, ${broke} broke`}>{[...Array(7).keys()].map(d => <i key={d} className={m.results[d] || ''} />)}</div>
      <footer><span>held–broke</span>{shown('lpsUSD', m.lpsPaid) ? <span>LPs earned <b className="num">{fmt$(m.lpsPaid)}</b></span> : <span>Settled</span>}</footer>
    </article>
  );
}

export function MarketCard({ m, path, preview }: { m: Market; path?: DayPath; preview?: boolean }) {
  if (m.phase === 'over') return <OverCard m={m} />;
  const pot = (m.hold ?? 0) + (m.brk ?? 0);
  const title = preview ? <>Will {m.ticker} hold today?</> : <a href={marketHref(m)}>Will {m.ticker} hold today?</a>;
  return (
    <article className={`mc7${preview ? '' : ' lift'}`}>
      <header>
        <TokenAvatar ticker={m.ticker} />
        <div><h3>{title}</h3><p>{m.phase === 'open' && !preview && <Ring frac={(m.closesInHours ?? 0) / 18} warn={(m.closesInHours ?? 0) < 0.8} />}{preview ? <>Day 1 of 7 · opens when you deploy</> : <>Day {Math.min(7, m.day + 1)} of 7 · {statusLine(m)}</>}</p></div>
      </header>
      <div className="mid7">
        <div className="chw7">{preview ? <><b className="ch">±2%</b><small>day 1 band</small></> : <Chance m={m} />}</div>
        {path && preview ? <div className="pv7"><BandSpark pts={path.pts} lo={path.lo} hi={path.hi} height={56} live={false} label="Starts at $1, inside a ±2% band for the day" /><div className="pvk"><span>starts at $1</span><span>band ±2% · 00:00–24:00</span></div></div>
          : path ? <BandSpark pts={path.pts} lo={path.lo} hi={path.hi} height={56} /> : <div className="bspark ghost" style={{ height: 56 }} />}
      </div>
      {m.phase === 'open' || preview ? <Sides m={m} preview={preview} />
        : m.phase === 'paused' ? <BandBar m={m} path={path} />
        : <div className="clsd7"><span>Bets closed. The 18:00–24:00 average decides.</span><b className="num">{left(m.settlesInHours ?? 0)}</b></div>}
      <footer><span>{shown('potUSD', pot) ? <><b className="num">{fmt$(pot)}</b> in today’s pot</> : 'Be first to bet today'}</span><span className="num">{priceTxt(m.priceUSD)}</span></footer>
    </article>
  );
}
