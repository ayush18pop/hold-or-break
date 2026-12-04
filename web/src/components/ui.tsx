'use client';
/* Small pieces every page shares (design/DESIGN-v7.md, section 6):
   - TokenAvatar: a coin's identity when it has no art, a low-chroma gradient from its ticker (identity, never state colour)
   - Num: a number that rolls when a new read changes it, and only then
   - Ring: the time left until 18:00, as a ring that empties
   - BandSpark: a day's price inside its band; orange appears only when the price nears or passes an edge */
import { useEffect, useRef, useState, type CSSProperties } from 'react';

const hash = (s: string) => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 3600; return h % 360; };

export function TokenAvatar({ ticker, size = 40 }: { ticker: string; size?: number }) {
  const h = hash(ticker || '?');
  const style: CSSProperties = { width: size, height: size, borderRadius: Math.round(size * 0.3), fontSize: Math.round(size * 0.4), background: `linear-gradient(135deg,hsl(${h} 26% 38%),hsl(${(h + 40) % 360} 24% 17%))` };
  return <span className="tav" style={style} aria-hidden="true">{(ticker || '?')[0]}</span>;
}

/** The text rolls in from below when the value rises, from above when it falls. Equal values never animate. */
export function Num({ value, text, className }: { value: number; text: string; className?: string }) {
  const prev = useRef(value), [st, setSt] = useState({ k: 0, dir: '' });
  useEffect(() => {
    if (value === prev.current) return;
    const dir = value > prev.current ? 'up' : 'dn'; prev.current = value;
    setSt(s => ({ k: s.k + 1, dir }));
  }, [value]);
  return <span className={`roll${className ? ' ' + className : ''}`}><span key={st.k} className={st.dir}>{text}</span></span>;
}

/** The share of the betting window (00:00–18:00) still left. */
export function Ring({ frac, warn }: { frac: number; warn?: boolean }) {
  // a clock face whose filled wedge is the time left (a thin open arc read as a loading spinner)
  const f = Math.max(0, Math.min(1, frac)), a = -Math.PI / 2 + f * 2 * Math.PI, x = (7 + 4.6 * Math.cos(a)).toFixed(2), y = (7 + 4.6 * Math.sin(a)).toFixed(2);
  const wedge = f >= 0.999 ? 'M7 2.4a4.6 4.6 0 1 1 0 9.2a4.6 4.6 0 1 1 0-9.2z' : f <= 0.001 ? '' : `M7 7L7 2.4A4.6 4.6 0 ${f > 0.5 ? 1 : 0} 1 ${x} ${y}Z`;
  return (
    <svg className="ring" viewBox="0 0 14 14" aria-hidden="true" style={{ color: warn ? 'var(--brk)' : undefined }}>
      <circle cx="7" cy="7" r="6" fill="none" stroke="currentColor" strokeOpacity=".7" strokeWidth="1.4" />
      <path d={wedge} fill="currentColor" fillOpacity=".7" />
    </svg>
  );
}

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null), [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth)); ro.observe(el); setW(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

let gid = 0;
const sgn = (v: number) => { const p = (v - 1) * 100, a = Math.abs(p); return (p >= 0 ? '+' : '−') + a.toFixed(a < 9.95 ? 1 : 0) + '%'; };

/** pts: [hour of the day, price ÷ the day's open]. lo/hi: the band as the same ratio. */
export function BandSpark({ pts, lo, hi, height, axis, live = true, draw, label }: {
  pts: [number, number][]; lo: number; hi: number; height: number; axis?: boolean; live?: boolean; draw?: boolean; label?: string;
}) {
  const [ref, W] = useWidth<HTMLDivElement>();
  const [id] = useState(() => 'bs' + ++gid);
  const last = pts.length ? pts[pts.length - 1] : [0, 1];
  const ping = useRef({ v: last[1], k: 0 });
  if (ping.current.v !== last[1]) ping.current = { v: last[1], k: ping.current.k + 1 };
  const H = height;
  let body = null;
  if (W > 0 && pts.length) {
    const pl = axis ? 4 : 2, pr = axis ? 56 : 6, pt = axis ? 14 : 5, pb = axis ? 22 : 5, iw = W - pl - pr, ih = H - pt - pb;
    const L = Math.log, bw = L(hi) - L(lo);
    let y0 = L(lo) - bw * 0.45, y1 = L(hi) + bw * 0.45;
    for (const [, v] of pts) { y0 = Math.min(y0, L(v) - bw * 0.08); y1 = Math.max(y1, L(v) + bw * 0.08); }
    const X = (h: number) => pl + (h / 24) * iw, Y = (v: number) => pt + (1 - (L(v) - y0) / (y1 - y0)) * ih;
    const v = last[1], out = v > hi || v < lo, nearHi = !out && L(hi) - L(v) < bw * 0.15, nearLo = !out && L(v) - L(lo) < bw * 0.15;
    const warmHi = v > hi || nearHi, warmLo = v < lo || nearLo, yh = Y(hi), yl = Y(lo);
    const d = pts.map(([h, p], i) => `${i ? 'L' : 'M'}${X(h).toFixed(1)} ${Y(p).toFixed(1)}`).join('');
    const tag = (val: number, txt: string, warm: boolean, solid?: boolean) => {
      const y = Math.max(pt + 9, Math.min(H - pb - 9, Y(val)));
      return <g key={txt + val}><rect x={W - pr + 6} y={y - 10} width={pr - 8} height={20} rx={6} fill={solid ? (out ? 'var(--brk)' : 'var(--text)') : 'rgba(10,15,22,.9)'} stroke={solid ? 'none' : warm ? 'var(--brk)' : 'color-mix(in srgb,var(--hold) 55%,transparent)'} />
        <text x={W - pr / 2 + 2} y={y + 4} textAnchor="middle" className={solid ? 'tg on' : warm ? 'tg w' : 'tg'}>{txt}</text></g>;
    };
    const showBoth = Math.abs(Y(v) - yh) > 20 && Math.abs(Y(v) - yl) > 20;
    body = (
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label || `Today: ${sgn(v)} against a band of ${sgn(lo)} to ${sgn(hi)}`}>
        <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--hold)" stopOpacity=".17" /><stop offset=".5" stopColor="var(--hold)" stopOpacity=".06" /><stop offset="1" stopColor="var(--hold)" stopOpacity=".17" /></linearGradient></defs>
        <rect x={pl} y={pt} width={iw} height={Math.max(0, yh - pt)} className={warmHi ? 'bz warm' : 'bz'} />
        <rect x={pl} y={yl} width={iw} height={Math.max(0, H - pb - yl)} className={warmLo ? 'bz warm' : 'bz'} />
        <rect x={pl} y={yh} width={iw} height={Math.max(0, yl - yh)} fill={`url(#${id})`} rx={axis ? 0 : 3} />
        <line x1={pl} x2={pl + iw} y1={yh} y2={yh} className={warmHi ? 'be warm' : 'be'} />
        <line x1={pl} x2={pl + iw} y1={yl} y2={yl} className={warmLo ? 'be warm' : 'be'} />
        {axis && <>
          <line x1={X(18)} x2={X(18)} y1={pt - 6} y2={H - pb} className="b18" />
          <text x={X(18) + 6} y={pt - 3} className="ax">{last[0] >= 18 ? 'The average decides' : '18:00 bets close'}</text>
          {[0, 6, 12, 18, 24].filter(h => W >= 420 || h % 12 === 0).map(h => <text key={h} x={X(h)} y={H - 6} textAnchor={h === 0 ? 'start' : h === 24 ? 'end' : 'middle'} className="ax">{String(h % 24).padStart(2, '0')}:00</text>)}
          {showBoth && tag(hi, sgn(hi), warmHi)}{showBoth && tag(lo, sgn(lo), warmLo)}{tag(v, sgn(v), false, true)}
        </>}
        <path d={d} fill="none" className={draw ? 'pl draw' : 'pl'} pathLength={draw ? 1 : undefined} strokeWidth={axis ? 2 : 1.6} />
        {live && !draw && <>
          <circle cx={X(last[0])} cy={Y(v)} r={9} className={out ? 'hg out' : 'hg'} />
          <circle key={ping.current.k} cx={X(last[0])} cy={Y(v)} r={3.5} className={out ? 'hd out' : 'hd'} />
        </>}
      </svg>
    );
  }
  return <div ref={ref} className="bspark" style={{ height: H }}>{body}</div>;
}

/** The logo's coin, mid-flip: green face, orange edge. */
export const CoinMark = ({ size = 24 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="11" cy="12" rx="7.5" ry="10" fill="var(--brk)" /><ellipse cx="13" cy="12" rx="7.5" ry="10" fill="var(--hold)" /></svg>
);

/** The page's light: the same sky as the launch page, set by the day's mood on <html data-mood>. */
export const Sky = () => <>{['calm', 'awake', 'out', 'final', 'over'].map(k => <div key={k} className="sky" data-m={k} />)}<div className="fx" /></>;
