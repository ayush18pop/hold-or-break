'use client';
/* The live betting chart (design/DESIGN-v6-simple.md): the price runs between two Break lines; outside them is the Break zone.
   Draws on its own animation frame from the engine's state, so React re-renders stay cheap. */
import { useEffect, useRef } from 'react';
import { S, sc, dayOf, priceAt, moveAt, bandOf, open, day, pct, clock, DAY, BETS_CLOSE, H_END } from '@/engine/model';

const RM = typeof window !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const css = (n: string) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const rgba = (hex: string, a: number) => { const m = hex.match(/^#([0-9a-f]{6})$/i); if (!m) return hex; const n = parseInt(m[1], 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };

type View = { x0: number; x1: number; padL: number; iw: number; tEnd: number };
type Tag = { y: number; txt: string; kind: 'edge' | 'price'; col?: string; ink?: string };
const mem = { yl: null as null | [number, number, boolean], inK: '', flash: 0, lastV: NaN, ping: 0 };

function draw(cv: HTMLCanvasElement, ro: HTMLElement | null): View | null {
  const ctx = cv.getContext('2d')!, s = sc(), W = cv.clientWidth, H = cv.clientHeight, dpr = Math.min(2, window.devicePixelRatio || 1), now = performance.now();
  if (!W || !H) return null;
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
  const padL = 12, padR = 66, padT = 26, padB = 24, iw = W - padL - padR, ih = H - padT - padB, t = S.t, week = S.view === 'week';
  const d0 = dayOf(t), x0 = week ? 0 : d0 * DAY, x1 = week ? H_END : (d0 + 1) * DAY;
  const val = (h: number) => (week ? priceAt(s, h) : moveAt(s, h, d0)), tEnd = Math.min(t, x1);
  const [blo, bhi] = bandOf(s, d0), BW = Math.log(bhi) - Math.log(blo);
  // y range: today's band plus a Break zone at least ~18% of the height on each side
  let mn = Infinity, mx = -Infinity;
  if (week) { for (let d = 0; d <= d0; d++) { const [lo, hi] = bandOf(s, d), o = open(s, d); mn = Math.min(mn, lo * o); mx = Math.max(mx, hi * o); } } else { mn = blo; mx = bhi; }
  for (let h = x0; h <= tEnd; h += 0.5) { const v = val(h); mn = Math.min(mn, v); mx = Math.max(mx, v); }
  { const v = val(tEnd); mn = Math.min(mn, v); mx = Math.max(mx, v); }
  const padY = week ? 0.12 : Math.max(0.12, BW * 0.3), lim = BW * 1.0; // today: at most 1 band-width of Break zone each side
  const target: [number, number] = week ? [Math.log(mn) - padY, Math.log(mx) + padY]
    : [Math.max(Math.log(mn), Math.log(blo) - lim) - padY, Math.min(Math.log(mx), Math.log(bhi) + lim) + padY];
  if (!mem.yl || mem.yl[2] !== week || !isFinite(mem.yl[0])) mem.yl = [target[0], target[1], week];
  else { mem.yl[0] += (target[0] - mem.yl[0]) * 0.15; mem.yl[1] += (target[1] - mem.yl[1]) * 0.15; }
  const [y0, y1] = mem.yl, X = (h: number) => padL + ((h - x0) / (x1 - x0)) * iw, Y = (v: number) => padT + (1 - (Math.log(v) - y0) / (y1 - y0)) * ih, cl = (y: number) => Math.max(padT, Math.min(padT + ih, y));
  const FC = (css('--f-chart') || 'Inter').trim() + ', system-ui, sans-serif', F10b = '700 10px ' + FC, F11 = '11px ' + FC, F11b = '600 11px ' + FC, F12b = '700 12px ' + FC;
  const C = { hold: css('--hold'), brk: css('--brk'), text: css('--text'), faint: css('--faint'), muted: css('--muted'), line: css('--line'), line2: css('--line2'), raised: css('--raised'), page: css('--page'), hink: css('--hold-ink'), bink: css('--brk-ink'), shade: css('--shade') || 'rgba(255,255,255,.035)', band: css('--band') || css('--hold-soft') };
  const ls = (v: string) => { (ctx as any).letterSpacing = v; };
  ctx.textBaseline = 'middle';
  const vNow = val(tEnd), segIn = (h: number) => { const d = dayOf(h), [lo, hi] = bandOf(s, d), m = moveAt(s, h, d); return m >= lo && m <= hi; }, insNow = segIn(tEnd);
  // exit flash: once, when the price leaves today's band
  if (!week) { const k = d0 + ':' + insNow; if (mem.inK && mem.inK.startsWith(d0 + ':') && mem.inK !== k && !insNow) mem.flash = now; mem.inK = k; }
  const tags: Tag[] = [], yTicks: [number, string][] = [];
  if (!week) { // % from today's open, at a round step that gives 4 to 6 lines
    const lo = Math.exp(y0) - 1, hi = Math.exp(y1) - 1, span = (hi - lo) * 100, step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 500].find(x => span / x <= 6) || 1000;
    for (let k = Math.ceil((lo * 100) / step); k * step <= hi * 100; k++) { const v = 1 + (k * step) / 100; if (v <= 0) continue; const y = Y(v);
      if (k === 0) { ctx.strokeStyle = 'rgba(255,255,255,.07)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(padL + iw, y); ctx.stroke(); }
      yTicks.push([y, k === 0 ? 'open' : pct(v)]); }
  }
  if (!week) {
    const yHi = cl(Y(bhi)), yLo = cl(Y(blo));
    // outside the band: a neutral wash, warm only on the side the price is near or past (no hatching)
    const Lv = Math.log(vNow), warmHi = vNow > bhi || Math.log(bhi) - Lv < BW * 0.25, warmLo = vNow < blo || Lv - Math.log(blo) < BW * 0.25;
    ctx.fillStyle = warmHi ? rgba(C.brk, vNow > bhi ? 0.16 : 0.11) : 'rgba(255,255,255,.018)'; ctx.fillRect(padL, padT, iw, yHi - padT);
    ctx.fillStyle = warmLo ? rgba(C.brk, vNow < blo ? 0.16 : 0.11) : 'rgba(255,255,255,.018)'; ctx.fillRect(padL, yLo, iw, padT + ih - yLo);
    { const g = ctx.createLinearGradient(0, yHi, 0, yLo); g.addColorStop(0, rgba(C.hold, 0.16)); g.addColorStop(0.5, rgba(C.hold, 0.06)); g.addColorStop(1, rgba(C.hold, 0.16)); ctx.fillStyle = g; ctx.fillRect(padL, yHi, iw, yLo - yHi); } // the Hold zone
    // zone names, on the side away from the price head
    const right = X(tEnd) < padL + iw * 0.5, lx = right ? X(d0 * DAY + BETS_CLOSE) - 8 : padL + 8;
    ctx.font = F10b; ctx.textAlign = right ? 'right' : 'left'; ls('1px');
    ctx.fillStyle = rgba(C.brk, 0.7); if (yHi - padT > 16) ctx.fillText('BREAK ↑', lx, yHi - 9); if (padT + ih - yLo > 16) ctx.fillText('BREAK ↓', lx, yLo + 10);
    ctx.fillStyle = rgba(C.hold, 0.7); ctx.fillText('HOLD', lx, yHi + 11); ls('0px');
    // the last 6 hours decide
    const xc = X(d0 * DAY + BETS_CLOSE), hNow = t - d0 * DAY; ctx.fillStyle = 'rgba(255,255,255,.025)'; ctx.fillRect(xc, padT, X(x1) - xc, ih);
    if (hNow > BETS_CLOSE) { const xn = X(Math.min(t, x1)), g = ctx.createLinearGradient(xc, 0, xn, 0); g.addColorStop(0, 'rgba(70,76,200,.10)'); g.addColorStop(1, 'rgba(70,76,200,.20)'); ctx.fillStyle = g; ctx.fillRect(xc, padT, xn - xc, ih); } // night falls on the deciding window
    ctx.strokeStyle = 'rgba(255,255,255,.16)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(xc, padT - 14); ctx.lineTo(xc, padT + ih); ctx.stroke();
    ctx.font = F10b; ls('1px'); const fl = hNow < BETS_CLOSE ? 'BETS CLOSE' : 'BETS CLOSED', fw = ctx.measureText(fl).width + 12;
    ctx.fillStyle = hNow < BETS_CLOSE ? C.text : C.raised; ctx.beginPath(); ctx.roundRect(xc - fw, padT - 22, fw, 16, [4, 0, 0, 4]); ctx.fill();
    ctx.fillStyle = hNow < BETS_CLOSE ? C.page : C.muted; ctx.textAlign = 'left'; ctx.fillText(fl, xc - fw + 6, padT - 14);
    ctx.fillStyle = C.muted; ctx.fillText('DECIDES', xc + 8, padT - 14); ls('0px');
    // running average in the window: what actually settles it
    const o = day(d0, t);
    if (o.avg != null) {
      const ya = cl(Y(o.avg)), ia = o.avg >= blo && o.avg <= bhi; ctx.strokeStyle = ia ? C.hold : C.brk; ctx.lineWidth = 1.5; ctx.setLineDash([1, 3]); ctx.beginPath(); ctx.moveTo(xc, ya); ctx.lineTo(X(tEnd), ya); ctx.stroke(); ctx.setLineDash([]);
      ctx.font = F10b; ctx.fillStyle = ia ? C.hold : C.brk; ctx.textAlign = 'left'; ctx.fillText('AVG', xc + 8, ya + (ya < padT + 14 ? 10 : -9));
    }
    // the band's two edges: quiet green, orange on the side the price is near or past
    [bhi, blo].forEach(e => {
      const y = Y(e), warm = e === bhi ? warmHi : warmLo; if (y < padT - 1 || y > padT + ih + 1) return;
      ctx.strokeStyle = warm ? rgba(C.brk, 0.75) : rgba(C.hold, 0.45); ctx.lineWidth = warm ? 1.5 : 1; ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(padL + iw, y); ctx.stroke();
      tags.push({ y, txt: pct(e), kind: 'edge', col: warm ? C.brk : C.hold });
    });
    ctx.font = F11; ctx.fillStyle = C.muted; ctx.textAlign = 'center';
    [0, 6, 12, 18, 24].forEach(hh => ctx.fillText(String(hh % 24).padStart(2, '0') + ':00', Math.min(Math.max(X(d0 * DAY + hh), padL + 16), padL + iw - 16), padT + ih + 14));
  } else {
    for (let d = 0; d < 7; d++) {
      if (d > d0) break; const [lo, hi] = bandOf(s, d), o = open(s, d), r = S.res[d];
      ctx.fillStyle = r && r.win === 'break' ? css('--brk-soft') : css('--hold-soft'); ctx.fillRect(X(d * DAY) + 1, Y(hi * o), X((d + 1) * DAY) - X(d * DAY) - 2, Y(lo * o) - Y(hi * o));
    }
    ctx.font = F11; ctx.fillStyle = C.muted; ctx.textAlign = 'center'; for (let d = 0; d < 7; d++) ctx.fillText('D' + (d + 1), X(d * DAY + 12), padT + ih + 14);
    let lastY = -1e9;
    [0.25, 0.5, 1, 2, 3, 5, 10, 20, 50].filter(v => Math.log(v) > y0 && Math.log(v) < y1).forEach(v => {
      const y = Y(v); if (Math.abs(y - lastY) < 18) return; lastY = y; ctx.strokeStyle = C.line; ctx.setLineDash(v === 1 ? [] : [2, 4]); ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(padL + iw, y); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = C.faint; ctx.textAlign = 'left'; ctx.fillText(v + '×', padL + iw + 8, y);
    });
  }
  // area under the price, in the colour of where it is now
  const pts: [number, number, number][] = []; for (let h = x0; h <= tEnd + 1e-9; h += 0.25) pts.push([X(h), Y(val(h)), h]);
  if (pts.length > 1) {
    ctx.save(); ctx.beginPath(); ctx.rect(padL, padT, iw, ih); ctx.clip();
    if (week) { const col = insNow ? C.hold : C.brk, gr = ctx.createLinearGradient(0, padT, 0, padT + ih); gr.addColorStop(0, rgba(col, 0.18)); gr.addColorStop(1, rgba(col, 0)); ctx.beginPath(); ctx.moveTo(pts[0][0], padT + ih); pts.forEach(p => ctx.lineTo(p[0], p[1])); ctx.lineTo(pts[pts.length - 1][0], padT + ih); ctx.closePath(); ctx.fillStyle = gr; ctx.fill(); }
    ctx.lineWidth = 2.25; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    for (let i = 1; i < pts.length; i++) { ctx.strokeStyle = segIn(pts[i][2]) ? C.text : C.brk; ctx.beginPath(); ctx.moveTo(pts[i - 1][0], pts[i - 1][1]); ctx.lineTo(pts[i][0], pts[i][1]); ctx.stroke(); }
    ctx.restore();
  }
  // live head: dashed line to the axis, pulsing dot, distance to the nearer Break line
  if (pts.length && !S.ended) {
    const tx = X(tEnd), ty = cl(Y(vNow)), col = insNow ? C.hold : C.brk;
    ctx.strokeStyle = rgba(col, 0.6); ctx.lineWidth = 1; ctx.setLineDash([2, 3]); ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(padL + iw, ty); ctx.stroke(); ctx.setLineDash([]);
    if (!week && insNow && t - d0 * DAY < BETS_CLOSE) {
      const up = Math.log(bhi) - Math.log(vNow) < Math.log(vNow) - Math.log(blo), e = up ? bhi : blo, ye = Y(e), dist = Math.abs(e / vNow - 1);
      if (Math.abs(ye - ty) > 26) {
        ctx.strokeStyle = rgba(C.brk, 0.7); ctx.setLineDash([1, 3]); ctx.beginPath(); ctx.moveTo(tx, ty + (up ? -7 : 7)); ctx.lineTo(tx, ye); ctx.stroke(); ctx.setLineDash([]);
        const lbl = `${Math.round(dist * 100)}% to Break`; ctx.font = F11b; const lw = ctx.measureText(lbl).width + 12, lx = Math.min(tx + 8, padL + iw - lw - 4), ly = (ty + ye) / 2;
        ctx.fillStyle = C.page; ctx.globalAlpha = 0.8; ctx.beginPath(); ctx.roundRect(lx, ly - 9, lw, 18, 9); ctx.fill(); ctx.globalAlpha = 1; ctx.strokeStyle = rgba(C.brk, 0.5); ctx.lineWidth = 1; ctx.stroke();
        ctx.fillStyle = C.brk; ctx.textAlign = 'left'; ctx.fillText(lbl, lx + 6, ly);
      }
    }
    if (vNow !== mem.lastV) { if (!isNaN(mem.lastV)) mem.ping = now; mem.lastV = vNow; }
    if (mem.ping && !RM) { const k = (now - mem.ping) / 700; if (k < 1) { ctx.strokeStyle = rgba(col, 0.55 * (1 - k)); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(tx, ty, 4.5 + 10 * (1 - (1 - k) ** 3), 0, 7); ctx.stroke(); } else mem.ping = 0; }
    ctx.fillStyle = rgba(col, 0.16); ctx.beginPath(); ctx.arc(tx, ty, 9, 0, 7); ctx.fill();
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(tx, ty, 4.5, 0, 7); ctx.fill(); ctx.strokeStyle = C.page; ctx.lineWidth = 1.5; ctx.stroke();
    const off = Y(vNow) < padT ? '↑ ' : Y(vNow) > padT + ih ? '↓ ' : '';
    tags.push({ y: ty, txt: off + (week ? priceAt(s, tEnd).toFixed(2) + '×' : pct(vNow)), kind: 'price', col, ink: insNow ? C.hink : C.bink });
  }
  // axis labels under the tags
  ctx.font = F11; ctx.fillStyle = C.muted; ctx.textAlign = 'left';
  const tagY = (y: number) => Math.max(padT + 9, Math.min(padT + ih - 9, y)); // where a tag is drawn (an off-scale price pins to the edge)
  yTicks.forEach(([y, txt]) => { if (y < padT + 6 || y > padT + ih - 6 || tags.some(g => Math.abs(tagY(g.y) - y) < 18)) return; ctx.fillText(txt, padL + iw + 10, y); });
  // axis tags (TradingView): the live price wins any overlap
  const pt = tags.find(g => g.kind === 'price');
  tags.forEach(g => {
    if (g.kind === 'edge' && pt && Math.abs(g.y - pt.y) < 20) return;
    const y = Math.max(padT + 9, Math.min(padT + ih - 9, g.y)); ctx.font = g.kind === 'price' ? F12b : F11b; const w = Math.max(ctx.measureText(g.txt).width + 12, 48), x = Math.min(padL + iw + 4, W - w - 1); // a wide tag never runs off the canvas
    if (g.kind === 'price') { ctx.fillStyle = g.col!; ctx.beginPath(); ctx.roundRect(x, y - 11, w, 22, 5); ctx.fill(); ctx.fillStyle = g.ink!; }
    else { ctx.fillStyle = 'rgba(10,15,22,.92)'; ctx.strokeStyle = rgba(g.col || C.brk, 0.7); ctx.lineWidth = 1; ctx.beginPath(); ctx.roundRect(x, y - 9, w, 18, 6); ctx.fill(); ctx.stroke(); ctx.fillStyle = g.col || C.brk; }
    ctx.textAlign = 'left'; ctx.fillText(g.txt, x + 6, y + 0.5);
  });
  if (mem.flash && !RM) { const k = (now - mem.flash) / 700; if (k < 1) { ctx.fillStyle = rgba(C.brk, 0.22 * (1 - k)); ctx.fillRect(padL, padT, iw, ih); } else mem.flash = 0; }
  // crosshair
  if (S.hover != null && S.hover >= x0 && S.hover <= tEnd) {
    const h = S.hover, x = X(h), v = val(h), y = Y(v); ctx.strokeStyle = C.muted; ctx.lineWidth = 1; ctx.setLineDash([2, 3]); ctx.beginPath(); ctx.moveTo(x, padT); ctx.lineTo(x, padT + ih); ctx.moveTo(padL, y); ctx.lineTo(padL + iw, y); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = C.text; ctx.beginPath(); ctx.arc(x, y, 3.5, 0, 7); ctx.fill();
    if (ro) ro.innerHTML = `Day ${dayOf(h) + 1}, ${clock(h)} · <b class="num">${week ? priceAt(s, h).toFixed(2) + '× launch' : pct(v) + ' today'}</b>`;
  } else if (ro && ro.textContent) ro.textContent = '';
  return { x0, x1, padL, iw, tEnd };
}

export default function Chart({ roId }: { roId: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current!; let raf = 0, view: View | null = null, hoverT = 0;
    const loop = () => { view = draw(cv, document.getElementById(roId)); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    const at = (cx: number) => { if (!view) return; const r = cv.getBoundingClientRect(), h = view.x0 + ((cx - r.left - view.padL) / view.iw) * (view.x1 - view.x0); S.hover = h >= view.x0 && h <= view.tEnd ? h : null; };
    const mv = (e: PointerEvent) => at(e.clientX);
    const lv = (e: PointerEvent) => { clearTimeout(hoverT); if (e.pointerType === 'touch') { hoverT = window.setTimeout(() => { S.hover = null; }, 2500); return; } S.hover = null; };
    cv.addEventListener('pointermove', mv); cv.addEventListener('pointerdown', mv); cv.addEventListener('pointerleave', lv);
    document.fonts?.ready.then(() => { mem.yl = null; });
    return () => { cancelAnimationFrame(raf); cv.removeEventListener('pointermove', mv); cv.removeEventListener('pointerdown', mv); cv.removeEventListener('pointerleave', lv); };
  }, [roId]);
  useEffect(() => { mem.yl = null; }, []);
  return <canvas id="cv" ref={ref} aria-label="Price against today's band" />;
}
export const resetChartScale = () => { mem.yl = null; };
