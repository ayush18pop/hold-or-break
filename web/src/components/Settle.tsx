'use client';
/* The day settles (design/DESIGN-v7.md, S5 pick E): the page dims, the day's tile in the week strip grows into the
   result card (FLIP from the tile's rect), a coin turns and lands on Held or Broke, the losing pot splits 70/30, your
   result counts up, and on a win one burst of confetti in the winning colour. Ends on Claim (if the chain owes you)
   or Continue, with Copy post beside it. Plays only for a day that settles while you watch, never on load. */
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { S, CH, sc, subscribe, getVersion, emit, fmt$, pct, dayOf, LP_CUT } from '@/engine/model';

const RM = () => typeof window !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

function CountUp({ to, ms = 900, sign }: { to: number; ms?: number; sign?: boolean }) {
  const [v, setV] = useState(RM() ? to : 0);
  useEffect(() => {
    if (RM()) { setV(to); return; }
    let raf = 0; const t0 = performance.now();
    const step = (now: number) => { const k = Math.min(1, (now - t0) / ms), e = 1 - (1 - k) ** 3; setV(to * e); if (k < 1) raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step); return () => cancelAnimationFrame(raf);
  }, [to, ms]);
  return <>{sign && to >= 0 ? '+' : sign ? '−' : ''}{fmt$(Math.abs(v))}</>;
}

const BITS = Array.from({ length: 22 }, (_, i) => ({ x: Math.cos((i / 22) * Math.PI * 2 + i) * (90 + (i * 37) % 70), y: -60 - ((i * 53) % 110), r: (i * 47) % 360, d: (i % 5) * 30 }));

export function Settle() {
  useSyncExternalStore(subscribe, getVersion, getVersion);
  const [d, setD] = useState<number | null>(null), [copied, setCopied] = useState(false), born = useRef(0), seen = useRef(new Set<number>()), card = useRef<HTMLDivElement>(null), resume = useRef(false);
  // a day that settles while the page is open (S.land is set only for a live settle, never on load)
  useEffect(() => {
    const l = S.land, now = performance.now();
    if (!born.current) born.current = now;
    if (l == null || seen.current.has(l)) return;
    seen.current.add(l);
    // only the day that just ended, settling while you watch (a chain catching up on load settles old days too)
    if (now - born.current < 4000 || l !== dayOf(S.t) - 1 || !S.res[l] || l >= 6 || S.result) return;
    setCopied(false); setD(l);
    if (!CH && S.playing) { S.playing = false; resume.current = true; emit(); }
  });
  // grow out of the tile
  useLayoutEffect(() => {
    if (d == null || !card.current || RM()) return;
    const tile = document.querySelector<HTMLElement>(`.days .dsq[data-d="${d}"]`), to = card.current.getBoundingClientRect();
    if (!tile) return;
    const fr = tile.getBoundingClientRect(), sx = fr.width / to.width, sy = fr.height / to.height;
    const dx = fr.left + fr.width / 2 - (to.left + to.width / 2), dy = fr.top + fr.height / 2 - (to.top + to.height / 2);
    card.current.animate([{ transform: `translate(${dx}px,${dy}px) scale(${sx},${sy})`, opacity: 0.4, borderRadius: '40px' }, { transform: 'none', opacity: 1 }], { duration: 520, easing: 'cubic-bezier(.23,1,.32,1)' });
  }, [d]);
  const close = () => { setD(null); if (resume.current) { resume.current = false; S.playing = true; emit(); } };
  useEffect(() => {
    if (d == null) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  });
  if (d == null) return null;
  const r = S.res[d]; if (!r) return null;
  const s = sc(), held = r.win === 'hold', net = r.mine + r.lpMine - r.staked, had = r.staked > 0 || r.lpMine > 0, won = r.staked > 0 && r.mine > r.staked;
  const lose = held ? r.P.B : r.P.H, claim = CH && CH.claimAll && CH.claimable.some(v => v > 0);
  const post = `${s.ticker} day ${d + 1} ${held ? 'held' : 'broke'} at ${pct(r.m)}.${had ? ` I ${net >= 0 ? 'made' : 'lost'} ${fmt$(Math.abs(net))} on Hold or Break.` : ''}`;
  return (
    <div className="stg7" role="dialog" aria-modal="true" aria-label={`Day ${d + 1} result`}>
      <div className="scrim7" onClick={close} />
      <div ref={card} className={`res7 glass ${held ? 'h' : 'b'}`}>
        <div className="coin7" aria-hidden="true"><i className="f h">H</i><i className="f b">B</i></div>
        <p className="lbl">Day {d + 1} of 7 · settled</p>
        <h2 className={held ? 'sideH' : 'sideB'}>{held ? 'Held' : 'Broke'}</h2>
        <p className="rwhy">The 18:00–24:00 average was <b className="num">{pct(r.m)}</b>, {held ? 'inside' : 'outside'} the band of {pct(r.lo)} to {pct(r.hi)}.</p>
        {lose >= 1 && <div className="split7">
          <div className="bar" aria-hidden="true"><i className={held ? 'h' : 'b'} /><u /></div>
          <div className="k num"><span><b>{fmt$((1 - LP_CUT) * lose)}</b> to {held ? 'Hold' : 'Break'} bettors</span><span><b>{fmt$(LP_CUT * lose)}</b> to LPs</span></div>
        </div>}
        {had ? <div className={`you7 ${net >= 0 ? 'up' : 'dn'}`}><span>You</span><b className="num"><CountUp to={net} sign /></b></div>
          : d < 6 ? <p className="rwhy">Day {d + 2} is open · bets close at 18:00.</p> : null}
        {won && !RM() && <div className="cf7" aria-hidden="true">{BITS.map((b, i) => <i key={i} style={{ ['--x' as string]: `${b.x}px`, ['--y' as string]: `${b.y}px`, ['--r' as string]: `${b.r}deg`, animationDelay: `${900 + b.d}ms` }} />)}</div>}
        <div className="acts">
          {claim ? <button className="cta h" disabled={CH!.claiming} onClick={async () => { await CH!.claimAll!(); close(); }}>{CH!.claiming ? 'Claiming…' : 'Claim'}</button>
            : <button className="cta n" onClick={close}>Day {d + 2} is open</button>}
          <button className="alt" onClick={async () => { try { await navigator.clipboard.writeText(post); } catch { /* clipboard blocked */ } setCopied(true); }}>{copied ? 'Copied' : 'Copy post'}</button>
        </div>
      </div>
    </div>
  );
}
