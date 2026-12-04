'use client';
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import Chart, { resetChartScale } from './Chart';
import {
  S, SC, CH, sc, subscribe, getVersion, emit, dayOf, day, state, readAt, quote, pots, priceAt, moveAt, bandOf, feeAt, dayFee, myLiq, mood, cases, openCase, restart, frame,
  setPlaying, setSpeed, placeBet, addLP, goNext, nextLabel, closeAll, closeToast, toast, readTable, fmt$, pct, pc, fairX, clock, left, esc,
  DAY, BETS_CLOSE, H_END, TEAM_DAY, LP_CUT, BREAK_CAP, POOL_LIQ, type Side, type Role,
} from '@/engine/model';
import { chainStart, knownAccount, short, ZERO, type ChainConfig } from '@/engine/chain';
import { configForPool } from '@/engine/launch';
import { ConnectSheet } from './ConnectSheet';
import { Settle } from './Settle';
import { WalletButton } from './WalletButton';
import { bootAccount } from '@/engine/session';
import { Nav } from './Nav';
import { Num, Ring, TokenAvatar } from './ui';

let askConnect = () => {};
function stubScenario(which: string, ticker: string) {
  if (SC[which]) return;
  const closes = Array.from({ length: 169 }, () => 1);
  const vols = Array.from({ length: 168 }, () => 0);
  SC[which] = { ticker, quote: 'USDC', closes, vols, fTotal: 0, seed: 1, created: '', pool: '', ratio: closes.slice(), cum: vols.map(() => 0), tot: 1, ev: [], marks: [] };
}

let CFG: ChainConfig | null = null; // the public chain's config, kept for Connect and the faucet

const useGame = () => useSyncExternalStore(subscribe, getVersion, getVersion);
const html = (h: string) => ({ dangerouslySetInnerHTML: { __html: h } });
const Lock = () => <svg className="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>;
const Check = () => <svg className="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>;
const sideName = (s: Side) => (s === 'hold' ? 'Hold' : 'Break');
/** Money you typed comes back exactly (the short $1.2k form is for glanceable totals). */
const exact$ = (v: number) => (v >= 1e6 ? fmt$(v) : '$' + Math.round(v).toLocaleString('en-US'));
const sideCls = (s: Side) => (s === 'hold' ? 'sideH' : 'sideB');

/* ---------- the replay bar: the offline replay's controls, and play/speed for the local time-warp demo (npm run demo).
   A public chain (or the local fork) has none: the clock is the chain's. ---------- */
function DemoBar() {
  useGame();
  if (CH && !CH.drivable) return null;
  return (
    <div className="demo" aria-label="Replay controls">
      <span className="tagp" id="tagp">{CH ? 'Local demo' : 'Replay'}</span>
      <span className="sp" />
      {!CH && (
        <select id="jump" aria-label="Jump to a moment" value="" onChange={e => { if (e.target.value === '') return; const v = +e.target.value; restart(v, true); if (v < H_END) { S.playing = false; emit(); } resetChartScale(); }}>
          <option value="">Jump to…</option>
          {cases().map(([l, t]) => <option key={l} value={t}>{l}</option>)}
        </select>
      )}
      <button className="ctl" id="play" aria-label={S.playing ? 'Pause' : 'Play'} onClick={() => setPlaying(!S.playing)}>
        {S.playing
          ? <span className="ic"><svg className="i" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16" rx="1" /><rect x="14" y="4" width="4" height="16" rx="1" /></svg></span>
          : <span className="ic"><svg className="i" viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5z" /></svg></span>}
      </button>
      <div className="seg" id="speed">{[1, 3].map(v => <button key={v} data-v={v} aria-pressed={S.speed === v} onClick={() => setSpeed(v)}>{v}×</button>)}</div>
      {!CH && <button className="ctl" id="restart" onClick={() => { restart(0); resetChartScale(); }}>Restart</button>}
    </div>
  );
}

/* ---------- header: launches ranked by how awake they are ---------- */
function Header() {
  useGame();
  const rows = Object.entries(SC).map(([k, s]) => {
    const t = Math.min(S.t, H_END - 0.01), d = dayOf(t), [lo, hi] = bandOf(s, d), m = moveAt(s, t, d), ins = m >= lo && m <= hi, r = readAt(s, t);
    return { k, s, d, m, ins, r, score: r ? r.p : ins ? 0.05 : 0.9 };
  });
  if (!S.ended) rows.sort((a, b) => b.score - a.score);
  const L = CH && CFG?.launches && CFG.launches.length > 1 ? CFG.launches : null, dayLen = (CFG?.hour || 1) * 24;
  const dayNo = (start: number) => Math.floor((Date.now() / 1000 - start) / dayLen) + 1;
  const pick = (k: string) => { if (k === S.sc) return; const t = S.ended ? null : S.t, pl = S.playing; S.sc = k; restart(t ?? openCase()); if (t != null) { S.playing = pl; emit(); } resetChartScale(); };
  return (
    <>
    <Nav active={typeof location !== 'undefined' && location.pathname === '/sim' ? 'sim' : 'markets'} onConnect={() => askConnect()} wallet={false}>
      {CH && <button className="lchip live" id="tagp" aria-label="On chain: contracts and your transactions" onClick={() => { S.info = 'chain'; emit(); }}>
        <span className={`ld${CH.fails >= 3 ? ' off' : ''}`} /><span id="livet">{CH.fails >= 3 ? 'Reconnecting' : 'Live'}</span><span className="x lx"> · {CH.label.replace(/\s*\(local fork\)/i, '')}</span>
      </button>}
      <Wallet />
    </Nav>
    <div className="railrow">
      <nav className="rail" id="rail" aria-label="Live launches">
        {L && L.filter(l => l.which !== S.sc).length > 0 && rows.length === 1 ? L.map(l => {
          if (l.which !== S.sc) { const n = dayNo(l.start); return <a key={l.which} className="lchip" href={`?launch=${l.which}`}><b>{l.ticker}</b><span className="x num">{n > 7 ? 'Week over' : `D${Math.max(1, n)}`}</span></a>; }
          const { k, s, d, m, ins, r } = rows[0];
          return <button key={k} className="lchip" data-k={k} aria-current><b>{s.ticker}</b><span className="x num">D{d + 1} {pct(m)}</span>
            {r ? <span className={`v num ${r.out ? 'b' : r.p >= 0.3 ? 'a' : 'h'}`}>BREAK {pc(r.p)}</span> : <span className={`v ${ins ? 'h' : 'b'}`}>{ins ? 'HOLD' : 'BREAK'}</span>}</button>;
        }) : rows.map(({ k, s, d, m, ins, r }) => (
          <button key={k} className="lchip" data-k={k} aria-current={k === S.sc} onClick={() => pick(k)}>
            <b>{s.ticker}</b><span className="x num">D{d + 1} {pct(m)}</span>
            {r ? <span className={`v num ${r.out ? 'b' : r.p >= 0.3 ? 'a' : 'h'}`}>BREAK {pc(r.p)}</span> : <span className={`v ${ins ? 'h' : 'b'}`}>{ins ? 'HOLD' : 'BREAK'}</span>}
          </button>
        ))}
      </nav>
    </div>
    </>
  );
}

/* ---------- wallet: the local demo's account, or Connect / the faucet on a public chain ---------- */
const readOnly = () => !!(CFG && CH && CH.you === ZERO);
function Wallet() {
  useGame();
  const [busy, setBusy] = useState('');
  if (readOnly()) return <WalletButton onConnect={() => askConnect()} onDisconnect={() => location.reload()} />;
  const faucet = CFG?.faucet && CH && S.bal < 1;
  if (CFG && !CFG.unlocked) return (
    <div className="hx-walletrow">
      <span className="num v" id="bal"><Num value={Math.round(S.bal * 100)} text={fmt$(S.bal)} /></span>
      {faucet && <button className="fau" disabled={!!busy} onClick={async () => {
        setBusy('Sending…');
        try {
          const r = await fetch(CFG!.faucet!, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ address: CH!.you }) });
          const j = await r.json().catch(() => ({}));
          toast(r.ok ? 'Sent: $1,000 test USDC, launch tokens for liquidity, and gas.' : esc(j.error || 'The faucet said no. Try again in a minute.'), 'var(--text)');
        } catch { toast('The faucet is offline.', 'var(--text)'); }
        setBusy('');
      }}>{busy || 'Get test funds'}</button>}
      <WalletButton onConnect={() => askConnect()} onDisconnect={() => location.reload()} />
    </div>
  );
  return (
    <div className="wallet"><span className="dot" /><span className="w">{S.wallet} ·</span><span className="num v" id="bal"><Num value={Math.round(S.bal * 100)} text={fmt$(S.bal)} /></span>
      {faucet && <button className="fau" disabled={!!busy} onClick={async () => {
        setBusy('Sending…');
        try {
          const r = await fetch(CFG!.faucet!, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ address: CH!.you }) });
          const j = await r.json().catch(() => ({}));
          toast(r.ok ? 'Sent: $1,000 test USDC, launch tokens for liquidity, and gas.' : esc(j.error || 'The faucet said no. Try again in a minute.'), 'var(--text)');
        } catch { toast('The faucet is offline.', 'var(--text)'); }
        setBusy('');
      }}>{busy || 'Get test funds'}</button>}
    </div>
  );
}

/* ---------- score: one number (the chance it breaks) before 18:00, the verdict after ---------- */
function Score() {
  useGame();
  const s = sc(), d = dayOf(S.t), o = day(d, S.t), st = state(S.t), h = S.t - d * DAY, r = S.ended ? null : readAt(s, S.t);
  const br = S.res.filter(x => x && x.win === 'break').length, settled = S.res.filter(Boolean).length;
  let why = '';
  if (S.ended) why = `Bets paid this pool's LPs <b>${fmt$(S.res.reduce((a, x) => a + (x ? x.lpTotal : 0), 0))}</b> this week`;
  else if (o.avg != null) why = `Average since 18:00: <b>${pct(o.avg)}</b>`;
  const phase = S.ended ? <>Day 7 of 7 · settled</>
    : st === 'open' ? <><Ring frac={(BETS_CLOSE - h) / BETS_CLOSE} warn={BETS_CLOSE - h < 1} />Day {d + 1} of 7 · bets close in <span className="num">{left(BETS_CLOSE - h)}</span></>
    : st === 'paused' ? <><Lock />Day {d + 1} · bets paused, price is outside the band</>
    : <><span className="dot" />Day {d + 1} · final 6 hours · settles in {left(DAY - h)}</>;
  return (
    <div className="score">
      <div className="who"><span id="tokA"><TokenAvatar ticker={s.ticker} size={34} /></span><h1 id="title">{s.ticker}</h1><span className={`phase${st === 'paused' ? ' paused' : ''}`} id="phase">{phase}</span></div>
      {!r && (
        <div className="verdict" id="vrow">
          <span className="now" id="nowlbl">{S.ended ? 'Week over' : 'If today ended now'}</span>
          {S.ended ? <><span className="big" id="verdict" style={{ fontSize: 28 }}>{S.res.filter(x => x && x.win === 'hold').length} held · {br} broke</span><button className="lnk7" id="seeweek" onClick={() => { S.result = true; emit(); }}>See the week</button></>
            : <span key={settled} className={`big ${o.win === 'hold' ? 'h' : 'b'}${settled ? ' wipe' : ''}`} id="verdict">{o.win === 'hold' ? 'HOLD' : 'BREAK'}</span>}
        </div>
      )}
      {r && (
        <div className="read" id="read">
          <div className="rk"><b className="num b" id="rB"><Num value={Math.round(r.p * 100)} text={pc(r.p)} /></b><span className="rkl">chance it breaks <button className="ibtn" id="rinfo" aria-label="Why this number" onClick={() => { S.info = 'read'; emit(); }}>i</button></span></div>
          <div className="rbar" aria-hidden="true"><i className="h" style={{ flexGrow: Math.max(1 - r.p, 0.01) }} /><i className="b" style={{ flexGrow: Math.max(r.p, 0.01) }} /></div>
          <div className="src1">{r.out ? `Outside the band: ${r.b} of ${r.n} days like this broke` : `${r.b} of ${r.n} similar launch days broke`}</div>
        </div>
      )}
      {(S.ended || S.view === 'week') && <div className="px"><div className="x num" id="px">{S.ended ? pct(priceAt(s, H_END)) : pct(o.spot)}</div><div className="sub">{S.ended ? 'since launch' : 'today'}</div></div>}
      {why && <div className="why" id="why"><span {...html(why)} /><button className="ibtn" id="ib" aria-label="The rules" onClick={() => { S.info = 'rules'; emit(); }}>i</button></div>}
    </div>
  );
}

/* ---------- week strip ---------- */
function Week() {
  useGame();
  const d0 = dayOf(S.t), br = S.res.filter(r => r && r.win === 'break').length, done = S.res.filter(Boolean).length;
  const land = S.land; useEffect(() => { if (land != null) { const t = setTimeout(() => { S.land = null; }, 500); return () => clearTimeout(t); } }, [land]);
  const tip = (() => {
    const d = S.tip; if (d == null) return ''; const r = S.res[d];
    if (!r) { const o = day(d, S.t); return `<b>Day ${d + 1}</b> is live. Band ${pct(o.lo)} to ${pct(o.hi)}.`; }
    const you = r.staked || r.lpMine ? ` · you <b>${r.mine + r.lpMine - r.staked >= 0 ? '+' : ''}${fmt$(r.mine + r.lpMine - r.staked)}</b>` : '';
    return `<b>Day ${d + 1}</b> ${r.win === 'hold' ? 'held' : 'broke'} at ${pct(r.m)} · band ${pct(r.lo)} to ${pct(r.hi)} · LPs got <b>${fmt$(r.lpTotal)}</b>${you}`;
  })();
  const toggle = (d: number) => { S.tip = S.tip === d ? null : d; emit(); };
  return (
    <div className="week">
      <div className="wh"><b>Launch week</b><span className="lbl num" id="wsum">{done ? `${done - br} held · ${br} broke` : ''}</span></div>
      <div className="days" id="days">
        {[...Array(7).keys()].map(d => {
          const r = S.res[d];
          if (r) return <button key={d} data-d={d} className={`dsq ${r.win === 'hold' ? 'held' : 'broke'}${land === d ? ' flip' : ''}`} aria-label={`Day ${d + 1}: ${r.win === 'hold' ? 'held' : 'broke'}`} onClick={() => toggle(d)}><b>{r.win === 'hold' ? 'Held' : 'Broke'}</b><span>D{d + 1}</span></button>;
          if (d === d0 && !S.ended) return <button key={d} data-d={d} className="dsq today" style={{ ['--p' as string]: Math.min(1, (S.t - d * DAY) / DAY) }} aria-label={`Day ${d + 1}: live`} onClick={() => toggle(d)}><b>Live</b><span>D{d + 1}</span><s aria-hidden="true" /></button>;
          return <span key={d} className="dsq future" aria-label={`Day ${d + 1}: not yet`}><span>D{d + 1}</span></span>;
        })}
      </div>
      <div className="dtip" id="dtip" {...html(tip)} />
    </div>
  );
}

/* ---------- live feed ---------- */
const av = (w: string) => w.replace(/[^a-z0-9]/gi, '').slice(0, 2).toUpperCase();
function Feed() {
  useGame();
  const s = sc(), out: { t: number; h: string; av: string; sys?: boolean }[] = [];
  for (const e of s.ev) { if (e.t > S.t) break; out.push(e.kind === 'bet' ? { t: e.t, h: `<b>${esc(e.who)}</b> bet <span class="num">${fmt$(e.amt)}</span> on <span class="${sideCls(e.side!)}">${sideName(e.side!)}</span>`, av: av(e.who) } : { t: e.t, h: `<b>${esc(e.who)}</b> added <span class="num">${fmt$(e.amt)}</span> liquidity`, av: av(e.who) }); }
  for (const m of s.marks) { if (m.t > S.t) continue; out.push({ t: m.t, h: m.kind === 'open' ? `<b>Day ${m.day + 1}</b> opens · ${s.ticker} team put <span class="num">${fmt$(TEAM_DAY)}</span> on <span class="sideH">Hold</span>` : m.kind === 'out' ? m.txt.replace('left the band', '<span class="sideB">left the band</span>') : m.txt, av: m.kind === 'open' ? s.ticker[0] : '', sys: m.kind !== 'open' }); }
  S.res.forEach((r, d) => { if (r) out.push({ t: (d + 1) * DAY - 0.001, h: `<b>Day ${d + 1}</b> <span class="${r.win === 'hold' ? 'sideH' : 'sideB'}">${r.win === 'hold' ? 'held' : 'broke'}</span> at ${pct(r.m)}${r.lpTotal >= 1 ? ` · LPs got <span class="num">${fmt$(r.lpTotal)}</span>` : ''}`, av: '', sys: true }); });
  for (const b of S.mine) if (b.t <= S.t) out.push({ t: b.t, h: `<b>You</b> bet <span class="num">${fmt$(b.amt)}</span> on <span class="${sideCls(b.side)}">${sideName(b.side)}</span>`, av: 'YOU' });
  for (const l of S.lps) if (l.t <= S.t) out.push({ t: l.t, h: `<b>You</b> ${l.amt < 0 ? 'removed' : 'added'} <span class="num">${fmt$(Math.abs(l.amt))}</span> liquidity`, av: 'YOU' });
  out.sort((a, b) => b.t - a.t);
  const prev = useRef(out.length), fresh = out.length > prev.current; useEffect(() => { prev.current = out.length; });
  const P = pots(dayOf(S.t), S.t);
  return (
    <section className="card feed" aria-label="Live">
      <div className="feed-head"><h2>Live</h2><span className="lbl num" id="bettors">{P.n > 1 && !S.ended ? `${P.n} betting today` : ''}</span></div>
      <ul id="feed">{out.slice(0, 6).map((i, k) => <li key={`${i.t}-${i.h.length}-${k}`} className={fresh && k === 0 ? 'new' : ''}><span className={`av ${i.sys ? 'sys' : ''}`}>{i.av}</span><span className="t" {...html(i.h)} /><span className="when num">D{dayOf(i.t) + 1} {clock(i.t)}</span></li>)}</ul>
      <div className="more" id="feedmore">{out.length > 6 ? `+${out.length - 6} earlier` : ''}</div>
    </section>
  );
}

/* ---------- How it works (visible; design/DESIGN-v6-simple.md) ---------- */
function How({ where }: { where: 'dk' | 'ph' }) {
  return (
    <section className={`card how ${where}`} aria-label="How it works">
      <h2>How it works<button onClick={() => { S.info = 'rules'; emit(); }}>All the rules</button></h2>
      <ol className="steps">
        <li><span><b>Pick a side.</b> <span className="h">Hold</span>: the price stays inside the band. <span className="b">Break</span>: it leaves.</span></li>
        <li><span><b>Bet before 18:00.</b> Bets pause while the price is outside.</span></li>
        <li><span><b>18:00–24:00 decides.</b> The average price settles it. Winners split the losing side; 30% goes to LPs.</span></li>
      </ol>
    </section>
  );
}

/* ---------- the amount box: typed text stays as typed; the number goes to the engine ---------- */
function Amount({ id, value, set, chips, disabled, fmt, tag }: { id: string; value: number; set: (v: number) => void; chips: number[]; disabled?: boolean; fmt: (v: number) => string; tag: string }) {
  const [txt, setTxt] = useState<string | null>(null);
  return (
    <div className="amt">
      <label className="row"><span>$</span><input id={id} inputMode="decimal" value={txt ?? String(value)} aria-label="Amount in USDC" disabled={disabled}
        onChange={e => { setTxt(e.target.value); set(Math.max(0, parseFloat(e.target.value) || 0)); }} onBlur={() => setTxt(null)} /></label>
      <div className="chips">{chips.map(v => <button key={v} {...{ [tag]: v }} disabled={disabled} onClick={() => { setTxt(null); set(v); }}>{fmt(v)}</button>)}</div>
    </div>
  );
}

/* ---------- slip: one action home, per role ---------- */
function MyBets() {
  const d0 = dayOf(S.t), today = S.mine.filter(b => b.day === d0 && b.t <= S.t && !S.ended), past = S.mine.filter(b => S.res[b.day]);
  if (!today.length && !past.length) return null;
  const o = day(d0, S.t), net = past.reduce((a, b) => { const r = S.res[b.day]!; return a + (b.side === r.win ? b.amt * r.multWin : 0) - b.amt; }, 0);
  return (
    <div className="pos"><span className="lbl">Your bets</span>
      {today.slice(0, 2).map((b, i) => (
        <div key={i} className={`it${i === 0 && S.justBet && performance.now() - S.justBet < 600 ? ' grow' : ''}`}>
          <span><span className={sideCls(b.side)}>{sideName(b.side)}</span> {fmt$(b.amt)}</span>
          <span className="r num"><b>{fmt$(b.side === o.win ? b.amt * o.multWin : 0)}</b><small>if today ended now</small></span>
        </div>
      ))}
      {today.length > 2 && <span className="sum"><span>+{today.length - 2} more today</span></span>}
      {past.length > 0 && <span className="sum"><span>Earlier days · {past.length} bet{past.length > 1 ? 's' : ''}</span><b className="num" style={{ color: 'var(--text)' }}>{net >= 0 ? '+' : ''}{fmt$(net)}</b></span>}
    </div>
  );
}
function ConnectCTA({ where }: { where: string }) { return <button className={`cta ${S.role !== 'trader' || S.side === 'hold' ? 'h' : 'b'}`} id={`go-${where}`} onClick={() => askConnect()}>{`Connect wallet to ${S.role === 'lp' ? 'add liquidity' : S.role === 'team' ? 'sponsor' : 'bet'}`}</button>; }
function Slip({ where }: { where: 'desk' | 'sheet' }) {
  useGame();
  const g = <>{where === 'sheet' && <div className="grab" />}<Roles /><ClaimBar /></>, d = dayOf(S.t), o = day(d, S.t), st = state(S.t), h = S.t - d * DAY, s = sc();
  const next = <button className="cta n" onClick={goNext}>{nextLabel()}</button>;
  if (S.role === 'trader') {
    if (st === 'over') {
      const n = S.mine.length, net = S.res.reduce((a, r) => a + (r ? r.mine - r.staked : 0), 0), won = S.res.filter(r => r && r.staked && r.mine > r.staked).length, bet = S.res.filter(r => r && r.staked).length;
      return <>{g}<h2>Your week <span className="lbl">{s.ticker}</span></h2>
        {n > 0 && <div className="receipt"><div><span>Bets placed</span><b className="num">{n}</b></div><div><span>Days you won</span><b className="num">{won} of {bet}</b></div><div><span>Net</span><b className="num">{net >= 0 ? '+' : ''}{fmt$(net)}</b></div></div>}{next}</>;
    }
    if (st === 'closed') {
      const PH = o.P.H, PB = o.P.B;
      return <>{g}<h2>Bets closed <span className="lbl num">settles in {left(DAY - h)}</span></h2>
        <div className="receipt"><div><span>Hold pays now</span><b className="num">{(PH ? 1 + ((1 - LP_CUT) * PB) / PH : 1).toFixed(2)}×</b></div><div><span>Break pays now</span><b className="num">{(PB ? 1 + ((1 - LP_CUT) * PH) / PB : 1).toFixed(2)}×</b></div></div>
        <MyBets /><div className="note">Day {Math.min(7, d + 2)} opens at midnight with a new band.</div></>;
    }
    const paused = st === 'paused', qB = quote('break', S.amt, S.t), qH = quote('hold', S.amt, S.t), q = S.side === 'break' ? qB : qH, capLeft = BREAK_CAP - o.P.B;
    let err = ''; if (S.amt > S.bal) err = 'More than your balance.'; else if (S.side === 'break' && S.amt > capLeft) err = `Break is near today's cap. Max ${fmt$(Math.max(0, capLeft))} more.`; else if (!(S.amt > 0)) err = 'Enter an amount.';
    const done = S.justBet && performance.now() - S.justBet < 1400 && S.mine.length, placing = CH && CH.placing, cerr = CH && CH.errKey === S.side + '|' + S.amt ? CH.err : '';
    const pick = (k: Side) => { if (paused) return; S.side = k; emit(); };
    const side = (k: Side) => (
      <button role="radio" className={`side ${k === 'hold' ? 'h' : 'b'}`} data-side={k} aria-checked={S.side === k} aria-pressed={S.side === k} disabled={paused} onClick={() => pick(k)}>
        {paused && <span className="lock"><Lock /></span>}<span className="n">{k === 'hold' ? 'Hold' : 'Break'}</span><span className="m">{k === 'hold' ? 'stays in the band' : 'leaves the band'}</span><span className="p num">pays {(k === 'hold' ? qH : qB).toFixed(2)}×</span>
      </button>
    );
    const msg = readOnly() ? '' : err || cerr;
    return <>{g}<h2>Will {s.ticker} stay in its band today?</h2>
      <div className={`sides tg7${paused ? ' off' : ''}`} role="radiogroup" aria-label="Your side" data-on={S.side}><i className="hl" aria-hidden="true" />{side('hold')}{side('break')}</div>
      <Amount id={`amt-${where}`} value={S.amt} set={v => { S.amt = v; emit(); }} chips={[10, 50, 100, 500]} disabled={paused} fmt={v => `$${v}`} tag="data-amt" />
      {!paused && <div className="receipt rc7">
        <div><span>You pay</span><b className="num">{exact$(S.amt)}</b></div>
        <div><span>{sideName(S.side)} pays</span><b className="num"><Num value={Math.round(q * 100)} text={q.toFixed(2) + '×'} /></b></div>
        <div className="win"><span>You’d win</span><b className={`num ${S.side === 'hold' ? 'sideH' : 'sideB'}`}><Num value={Math.round(S.amt * q)} text={exact$(S.amt * q)} /></b></div>
      </div>}
      {readOnly() && !paused ? <ConnectCTA where={where} />
        : placing ? <button className={`cta ${S.side === 'hold' ? 'h' : 'b'} busy`} id={`go-${where}`} disabled><span className="spin" aria-hidden="true" />Placing on chain…</button>
        : done ? <button className={`cta done ${S.mine[0].side === 'hold' ? 'h' : 'b'}`} id={`go-${where}`}><svg className="i ck7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" pathLength={1} /></svg>{fmt$(S.mine[0].amt)} on {sideName(S.mine[0].side)}</button>
        : <button className={`cta ${paused ? '' : S.side === 'hold' ? 'h' : 'b'}`} id={`go-${where}`} disabled={paused || !!err} onClick={placeBet}>
            {paused ? 'Opens if it comes back inside' : <>Bet {exact$(S.amt)} on {sideName(S.side)}</>}
          </button>}
      {paused ? <div className="why-paused"><Lock /><span><b>Bets are paused:</b> the price is outside today&apos;s Hold zone, where a Break bet would be almost free money. They reopen if it comes back inside before 18:00.</span></div>
        : <div key={msg} className={`note ${msg ? 'err shake' : ''}`} role={msg ? 'alert' : undefined}>{msg}</div>}<MyBets /></>;
  }
  if (S.role === 'lp' && CH && CH.pos !== undefined) return <>{g}<LPChain /></>;
  if (S.role === 'team' && CH && CH.sponsors !== undefined) return <>{g}<SponsorChain /></>;
  if (S.role === 'lp') {
    const liq = S.lps.reduce((a, l) => a + l.amt, 0), act = myLiq(d), lpToday = act ? (o.lpTotal * act) / (POOL_LIQ + act) : 0, feeToday = act * (feeAt(s, S.t) - feeAt(s, d * DAY));
    const week = S.res.reduce((a, r) => a + (r ? r.lpMine : 0), 0), lim = (CH ? 2 : 1) * S.bal, over = S.lpAmt > lim;
    const form = S.ended ? null : <>
      <Amount id={`lpamt-${where}`} value={S.lpAmt} set={v => { S.lpAmt = v; emit(); }} chips={[500, 1000, 2500, 5000]} fmt={fmt$} tag="data-lpamt" />
      {CH && CH.lpBusy ? <button className="cta n" disabled>Adding on chain…</button> : <button className="cta n" id={`lpgo-${where}`} disabled={!(S.lpAmt > 0 && !over)} onClick={addLP}>Add {fmt$(S.lpAmt)}{liq ? ' more' : ''}</button>}
      <div className={`note ${over ? 'err' : ''}`}>{over ? (CH ? 'Needs more USDC than you have.' : 'More than your balance.') : liq && act < liq ? 'New liquidity starts earning from bets at midnight.' : CH ? `Half USDC, half ${s.ticker}. Full range. Earns from bets at midnight.` : 'Earns from bets from the next midnight. Full range.'}</div>
    </>;
    const a = S.lpAmt > 0 ? S.lpAmt : 1000, yFee = d > 0 ? dayFee(s, d - 1) : feeAt(s, S.t);
    if (!liq) return <>{g}<h2>Add liquidity <span className="lbl">{s.ticker} / {s.quote}</span></h2>
      {!S.ended && <><div className="receipt"><div><span>Your {fmt$(a)}, from bets today</span><b className="num">{fmt$((o.lpTotal * a) / (POOL_LIQ + a))}</b></div><div><span>From swap fees, {d > 0 ? "at yesterday's rate" : 'so far today'}</span><b className="num">{fmt$(a * yFee)}</b></div></div><div className="note">LPs get 30% of the losing side every day. &quot;From bets&quot; is if today ended now.</div></>}
      {form}{S.ended && next}</>;
    return <>{g}<h2>Your liquidity <span className="lbl num">{fmt$(liq)}</span></h2>
      <div className="receipt"><div><span>{S.ended ? 'From bets, last day' : 'From bets today, if it ended now'}</span><b className="num">{fmt$(lpToday)}</b></div><div><span>From swap fees today</span><b className="num">{fmt$(feeToday)}</b></div><div><span>From bets this week</span><b className="num">{fmt$(week)} <span className="lbl">{((week / liq) * 100).toFixed(2)}%</span></b></div></div>{form}</>;
  }
  const P = o.P, r = o.win === 'hold' ? (TEAM_DAY / P.H) * (1 - LP_CUT) * P.B : -TEAM_DAY, week = S.res.reduce((a, x) => a + (x ? x.team : 0), 0), paidLP = S.res.reduce((a, x) => a + (x && x.win === 'break' ? LP_CUT * x.P.H : 0), 0);
  const rr = S.ended ? null : readAt(s, S.t);
  const note = rr ? (rr.p >= 0.3 ? `Awake day: ${rr.b} of ${rr.n} days like this broke. If it breaks, your $5k pays LPs and Break bettors.` : `Quiet so far: ${rr.b} of ${rr.n} days like this broke. You likely win the Break bets.`) : o.win === 'hold' ? 'Calm day: you win most of the Break bets.' : 'Wild day: your money pays LPs and Break bettors.';
  return <>{g}<h2>Your Hold money <span className="lbl">{s.ticker} team</span></h2>
    <div className="receipt"><div><span>On Hold today</span><b className="num">{fmt$(TEAM_DAY)}</b></div><div><span>{S.ended ? 'Last day' : 'If today ended now'}</span><b className="num">{r >= 0 ? '+' : '−'}{fmt$(Math.abs(r))}</b></div><div><span>This week so far</span><b className="num">{week >= 0 ? '+' : '−'}{fmt$(Math.abs(week))}</b></div><div><span>Paid to LPs on wild days</span><b className="num">{fmt$(paidLP)}</b></div></div>
    <div className="note">{note}</div></>;
}

/* ---------- what you do here: bet, provide liquidity, or sponsor Hold (any wallet; the token team usually does) ---------- */
function Roles() {
  useGame();
  const list: Role[] = ['trader', 'lp', 'team'];
  return (
    <div className="seg roles" id="role" role="tablist" aria-label="What you do">
      {list.map(r => <button key={r} role="tab" data-v={r} aria-selected={S.role === r} aria-pressed={S.role === r} onClick={() => { S.role = r; if (r === 'lp' && S.lpAmt > S.bal) S.lpAmt = Math.max(0, Math.min(1000, Math.floor(S.bal / 10) * 10)); emit(); }}>{r === 'trader' ? 'Bet' : r === 'lp' ? 'Liquidity' : 'Sponsor'}</button>)}
    </div>
  );
}

/* ---------- your winnings: one Claim for every day you won ---------- */
function ClaimBar() {
  useGame();
  if (!CH || !CH.claimAll) return null;
  const days = CH.claimable.map((v, d) => [v, d] as const).filter(([v]) => v > 0), total = days.reduce((a, [v]) => a + v, 0);
  if (!days.length) return null;
  return (
    <div className="claimbar">
      <span><b className="num">{fmt$(total)}</b> to claim<small>{days.length === 1 ? `Day ${days[0][1] + 1}` : `${days.length} days`} won</small></span>
      <button className="cta h" disabled={CH.claiming} onClick={() => CH!.claimAll!()}>{CH.claiming ? 'Claiming…' : 'Claim'}</button>
    </div>
  );
}

/* ---------- liquidity on chain: what you have, what it earned, add or remove ---------- */
function LPChain() {
  useGame();
  const [mode, setMode] = useState<'add' | 'remove'>('add'), [frac, setFrac] = useState(0.5);
  const s = sc(), p = CH!.pos, busy = CH!.lpBusy, d = dayOf(S.t), o = day(d, S.t);
  const needUSDC = S.lpAmt / 2, needTok = needUSDC / Math.max(1e-12, priceUSD()), short$ = needUSDC > S.bal, shortTok = needTok > (CH!.tokBal ?? 0);
  const m = p ? mode : 'add';
  const a = S.lpAmt > 0 ? S.lpAmt : 1000, today = (o.lpTotal * a) / (POOL_LIQ + a);
  return <>
    <h2>{p ? <>Your liquidity <span className="lbl num">{fmt$(p.usd)}</span></> : <>Add liquidity <span className="lbl">{s.ticker} / USDC</span></>}</h2>
    {p ? <div className="receipt">
      <div><span>In the pool</span><b className="num">{fmt$(p.usdc)} + {fmtTok(p.tok)} {s.ticker}</b></div>
      <div><span>Earned so far</span><b className="num sideH">+{fmt$(p.earned)}</b></div>
    </div> : !S.ended && <div className="receipt">
      <div><span>{fmt$(a)} would earn from bets today</span><b className="num">{fmt$(today)}</b></div>
    </div>}
    {p && !S.ended && <div className="seg lpmode" role="tablist">{(['add', 'remove'] as const).map(k => <button key={k} aria-pressed={m === k} onClick={() => setMode(k)}>{k === 'add' ? 'Add' : 'Remove'}</button>)}</div>}
    {m === 'add' && !S.ended && <>
      <Amount id="lpamt" value={S.lpAmt} set={v => { S.lpAmt = v; emit(); }} chips={[500, 1000, 2500, 5000]} fmt={fmt$} tag="data-lpamt" />
      {busy ? <button className="cta n" disabled>Adding on chain…</button>
        : <button className="cta n" id="lpgo" disabled={!(S.lpAmt > 0) || short$ || shortTok} onClick={addLP}>Add {fmt$(S.lpAmt)}</button>}
      <div className={`note ${short$ || shortTok ? 'err' : ''}`}>{short$ ? `Needs ${fmt$(needUSDC)} USDC. You have ${fmt$(S.bal)}.` : shortTok ? `Needs ${fmtTok(needTok)} ${s.ticker}. You have ${fmtTok(CH!.tokBal ?? 0)}.` : `Takes ${fmt$(needUSDC)} USDC + ${fmtTok(needTok)} ${s.ticker}.`}</div>
    </>}
    {(m === 'remove' || (S.ended && p)) && <>
      <div className="chips fr">{[0.25, 0.5, 1].map(f => <button key={f} aria-pressed={frac === f} onClick={() => setFrac(f)}>{f === 1 ? 'All' : f * 100 + '%'}</button>)}</div>
      {busy ? <button className="cta n" disabled>Removing on chain…</button>
        : <button className="cta n" id="lprm" onClick={() => CH!.removeLP!(frac)}>Remove {frac === 1 ? 'all' : frac * 100 + '%'} · {fmt$(p!.usd * frac)}</button>}
      <div className="note">Back to your wallet: {fmt$(p!.usdc * frac)} + {fmtTok(p!.tok * frac)} {s.ticker}, earnings included.</div>
    </>}
  </>;
}
const fmtPrice = (v: number) => (v >= 1 ? v.toFixed(2) : v >= 0.01 ? v.toFixed(4) : v.toPrecision(3));
const fmtTok = (v: number) => (v >= 1e6 ? (v / 1e6).toFixed(1) + 'M' : v >= 1e4 ? Math.round(v / 1e3) + 'k' : v >= 100 ? Math.round(v).toLocaleString('en-US') : v.toFixed(2));
/** the launch token's price in USDC now (the chain's spot; the model's launch price is $0.01) */
const priceUSD = () => CH?.priceUSD || 0.01 * priceAt(sc(), S.t);

/* ---------- sponsor Hold: the token team (or anyone) puts money on Hold every day ---------- */
function SponsorChain() {
  useGame();
  const [per, setPer] = useState(1000), [busy, setBusy] = useState(''), [err, setErr] = useState('');
  const s = sc(), list = CH!.sponsors || [], mine = list.find(x => x.mine), d = dayOf(S.t), h = S.t - d * DAY;
  const daysLeft = Math.max(0, 7 - d - (h >= BETS_CLOSE ? 1 : 0)), total = per * daysLeft, full = list.length >= 4;
  const go = async (fn: () => Promise<string>, label: string) => { setBusy(label); setErr(''); const e = await fn(); setBusy(''); if (e) setErr(e); else toast(label === 'w' ? 'Withdrawn to your wallet.' : `You sponsor ${fmt$(per)} of Hold a day.`, 'var(--text)'); };
  return <>
    <h2>Sponsor Hold <span className="lbl">{s.ticker}</span></h2>
    <div className="note" style={{ marginTop: -6 }}>Puts money on Hold every day. Calm days win the Break bets; wild days pay LPs.</div>
    {list.length > 0 && <div className="receipt">{list.map(x => <div key={x.who}><span>{x.mine ? 'You' : x.name}</span><b className="num">{fmt$(x.perDay)}/day <span className="mut">· {fmt$(x.balance)} left</span></b></div>)}</div>}
    {mine ? (S.ended
      ? (mine.balance > 0 ? <button className="cta n" disabled={!!busy} onClick={() => go(CH!.withdrawSponsor!, 'w')}>{busy ? 'Withdrawing…' : `Withdraw ${fmt$(mine.balance)}`}</button> : null)
      : <div className="note">Your {fmt$(mine.perDay)} goes on Hold at each day's open. Anything not staked comes back after day 7.</div>)
      : !S.ended && daysLeft > 0 && !full && !readOnly() ? <>
        <Amount id="spamt" value={per} set={setPer} chips={[500, 1000, 2500, 5000]} fmt={fmt$} tag="data-sp" />
        <button className="cta h" disabled={!!busy || !(per > 0) || total > S.bal} onClick={() => go(() => CH!.sponsor!(per), 's')}>{busy ? 'Sponsoring on chain…' : `Sponsor ${fmt$(per)} a day`}</button>
        <div className={`note ${err || total > S.bal ? 'err' : ''}`}>{err || (total > S.bal ? `Needs ${fmt$(total)} up front. You have ${fmt$(S.bal)}.` : `${fmt$(total)} up front for ${daysLeft} day${daysLeft > 1 ? 's' : ''}. Unused money comes back after day 7.`)}</div>
      </> : readOnly() ? <ConnectCTA where="sp" /> : full ? <div className="note">This launch has its 4 sponsors.</div> : null}
  </>;
}

/* ---------- phone: the pinned bar opens the sheet ---------- */
function PhoneBar() {
  useGame();
  const st = state(S.t), d = dayOf(S.t), open = (p?: Side) => { if (p) S.side = p; S.sheet = true; emit(); };
  let inner: ReactNode;
  if (S.role === 'trader') {
    if (st === 'open') inner = <><button className="h" data-p="hold" onClick={() => open('hold')}><span className="n">HOLD</span><span className="p num">stays in · {quote('hold', S.amt, S.t).toFixed(2)}×</span></button><button className="b" data-p="break" onClick={() => open('break')}><span className="n">BREAK</span><span className="p num">leaves · {quote('break', S.amt, S.t).toFixed(2)}×</span></button></>;
    else if (st === 'paused') inner = <><button className="off" onClick={() => open()}><span className="n"><Lock />HOLD</span><span className="p">paused</span></button><button className="off" onClick={() => open()}><span className="n"><Lock />BREAK</span><span className="p">paused</span></button></>;
    else if (st === 'over') inner = <button className="n1" onClick={goNext}><span className="n">{nextLabel()}</span></button>;
    else { const mine = S.mine.filter(b => b.day === d).length; inner = mine ? <button className="off" onClick={() => open()}><span className="n">Your bets today · {mine}</span><span className="p">settles in {left(DAY - (S.t - d * DAY))}</span></button> : <div className="pstat"><span className="n">Bets closed</span><span className="p">day {d + 1} settles in {left(DAY - (S.t - d * DAY))}</span></div>; }
  } else if (S.role === 'lp') { const liq = S.lps.reduce((a, l) => a + l.amt, 0); inner = <button className="n1" onClick={() => open()}><span className="n">{CH?.pos ? 'Your liquidity' : liq ? 'Your liquidity' : 'Add liquidity'}</span>{CH?.pos ? <span className="p num">{fmt$(CH.pos.usd)} · +{fmt$(CH.pos.earned)} earned</span> : liq > 0 && <span className="p num">{fmt$(S.res.reduce((a, r) => a + (r ? r.lpMine : 0), 0))} from bets this week</span>}</button>; }
  else inner = <button className="n1" onClick={() => open()}><span className="n">Sponsor Hold</span></button>;
  return <div className="pbar" id="pbar">{inner}</div>;
}

/* ---------- dialogs ---------- */
function Info() {
  useGame();
  const tab = S.info, d = dayOf(S.t), o = day(d, S.t), r = readAt(sc(), S.t);
  const sum = (keys: string[]) => keys.reduce((a, k) => [a[0] + readTable[k][0], a[1] + readTable[k][1]], [0, 0]), inTen = ([b, n]: number[]) => Math.round((b / n) * 10);
  const yb = sum(['0|broke|1', '0|broke|0']), yh = sum(['0|held|1', '0|held|0']), cm = readTable['1|held|0'];
  const ex = r && !r.out ? <>Now: fair {fairX(r.p)}, Break pays <b>{quote('break', S.amt, S.t).toFixed(2)}×</b>.</> : null;
  const set = (t: 'read' | 'rules' | 'chain') => { S.info = t; emit(); };
  return (
    <div className={`dlg${tab ? ' on' : ''}`} id="info" role="dialog" aria-label="How it works">
      {tab && <>
        <h3>How it works</h3>
        <div className="seg" id="itab"><button aria-pressed={tab === 'read'} onClick={() => set('read')}>Read a day</button><button aria-pressed={tab === 'rules'} onClick={() => set('rules')}>Rules</button>{CH && <button aria-pressed={tab === 'chain'} onClick={() => set('chain')}>On chain</button>}</div>
        {tab === 'read' && <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {r && <div className="receipt"><div><span>Similar days that broke</span><b className="num">{r.b} of {r.n}</b></div><div><span>What makes it similar</span><b>{r.chips.filter(c => c[1]).map(c => c[0]).join(' · ') || 'Calm'}</b></div></div>}
          <ol className="steps">
            <li><span><b>Runs:</b> after a broken day, {inTen(yb)} in 10 break. After a calm one, {Math.max(1, inTen(yh))} in 10.</span></li>
            <li><span><b>Early swings</b> or a price past halfway to an edge mean more breaks.</span></li>
            <li><span><b>Good bet:</b> it pays more than 1 ÷ the chance. {ex}</span></li>
          </ol>
          <p className="src">From 252 days of 36 real Base launches. A guide, not a promise.</p>
        </div>}
        {tab === 'rules' && <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <ol className="steps">
            <li><span>Today&apos;s band: <b>{pct(o.lo)} to {pct(o.hi)}</b>, set at midnight from yesterday&apos;s fees.</span></li>
            <li><span>Bet until <b>18:00</b>. Paused while the price is outside.</span></li>
            <li><span>The average price <b>18:00–24:00</b> decides.</span></li>
            <li><span>Losers pay <b>70%</b> to winners, <b>30%</b> to LPs.</span></li>
          </ol>
          <div className="receipt"><div><span>Hold today</span><b className="num">{fmt$(o.P.H)}</b></div><div><span>Break today</span><b className="num">{fmt$(o.P.B)} <span style={{ color: 'var(--muted)', fontWeight: 400 }}>· cap ${BREAK_CAP / 1000}k</span></b></div></div>
        </div>}
        {tab === 'chain' && CH && <div id="ip-chain" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <p className="src" style={{ margin: 0 }}>Every number here is read from these contracts. Your winnings are claimed for you after each day.</p>
          <div className="receipt">{([['Hook', CH.info.hook], ['Market', CH.info.market], ['Pool', CH.info.pool]] as const).map(([l, a]) => <div key={l}><span>{l}</span><b className="num">{short(a)}</b></div>)}<div><span>Block</span><b className="num">{CH.block.toLocaleString('en-US')}</b></div></div>
          {CH.txs.length > 0 && <div className="receipt">{CH.txs.map(x => <div key={x.hash}><span>{x.what}</span><b className="num">{x.ok ? 'block ' + x.block.toLocaleString('en-US') : 'reverted'}</b></div>)}</div>}
        </div>}
        <button className="cta n" onClick={closeAll}>Got it</button>
      </>}
    </div>
  );
}
function Result() {
  useGame();
  const [copied, setCopied] = useState(false);
  if (!S.ended) return <div className="dlg" id="result" role="dialog" aria-label="Week result" />;
  const s = sc(), res = S.res.filter(Boolean) as NonNullable<(typeof S.res)[number]>[], br = res.filter(r => r.win === 'break').length;
  const staked = S.mine.reduce((a, b) => a + b.amt, 0), won = res.reduce((a, r) => a + r.mine, 0), lp = res.reduce((a, r) => a + r.lpMine, 0), net = won + lp - staked;
  const lpAll = res.reduce((a, r) => a + r.lpTotal, 0), has = S.mine.length || S.lps.length;
  const post = `${s.ticker} launch week: ${7 - br} held, ${br} broke.${has ? ` I ${net >= 0 ? 'made' : 'lost'} ${fmt$(Math.abs(net))} on Hold or Break.` : ''}`;
  return (
    <div className={`dlg${S.result ? ' on' : ''}`} id="result" role="dialog" aria-label="Week result">
      <div className="stamp">{7 - br} held · <span className="sideB" style={{ fontWeight: 700 }}>{br} broke</span></div>
      <div className="days">{res.map((r, d) => <span key={d} className={`dsq ${r.win === 'hold' ? 'held' : 'broke'}`}><b>{r.win === 'hold' ? 'Held' : 'Broke'}</b><span>D{d + 1}</span></span>)}</div>
      <p>{s.ticker}&apos;s launch week is over. Bets on this pool paid its LPs <b>{fmt$(lpAll)}</b>.</p>
      {has ? <div className="mine"><span className="lbl">You</span><span className="v num">{net >= 0 ? '+' : ''}{fmt$(net)}</span></div> : null}
      <button className={`cta n${copied ? ' done' : ''}`} onClick={async () => { try { await navigator.clipboard.writeText(post); } catch { /* clipboard blocked */ } setCopied(true); }}>{copied ? <><Check />Copied</> : 'Copy post'}</button>
      <button className="alt" onClick={goNext}>{nextLabel()}</button>
    </div>
  );
}
function Toasts() {
  useGame();
  return <div className="toasts" id="toasts">{S.toasts.map(t => (
    <div key={t.id} className="toast"><span className="k" style={{ background: t.color }} /><span {...html(t.msg)} />
      {t.act && <button className="act" onClick={() => { closeToast(t.id); t.act!.fn(); }}>{t.act.label}</button>}<button aria-label="Close" onClick={() => closeToast(t.id)}>×</button></div>
  ))}</div>;
}

/* ---------- the page ---------- */
export default function App() {
  useGame();
  const [ready, setReady] = useState(false);
  const [connectOpen, setConnectOpen] = useState(false);
  useEffect(() => { askConnect = () => setConnectOpen(true); void bootAccount(); return () => { askConnect = () => {}; }; }, []);
  useEffect(() => {
    let raf = 0, last = performance.now();
    (async () => {
      const QP = new URLSearchParams(location.search), base = process.env.NEXT_PUBLIC_CONFIG_URL, lq = QP.get('launch');
      const sim = location.pathname === '/sim';
      const poolQ = QP.get('pool');
      const remote = base && lq ? `${base}${base.includes('?') ? '&' : '?'}launch=${encodeURIComponent(lq)}` : base;
      let poolMiss = false;
      if (!QP.has('offline') && !sim) {
        try {
          if (poolQ) {
            poolMiss = true;
            if (base && /^0x[0-9a-fA-F]{64}$/.test(poolQ)) {
              const r = await fetch(base);
              if (r.ok) {
                const cfg = (await r.json()) as ChainConfig;
                CFG = cfg;
                cfg.you = (await knownAccount()) || ZERO;
                const built = await configForPool(cfg, poolQ as `0x${string}`);
                stubScenario(built.which, built.ticker);
                await chainStart({ ...built, you: cfg.you, unlocked: false, drivable: false });
                poolMiss = false;
              }
            }
            if (poolMiss) setTimeout(() => toast('That coin is not on this market.', 'var(--text)'), 400);
          } else {
            const r = await fetch(remote || '/chain/config');
            if (r.ok) {
              const cfg = (await r.json()) as ChainConfig;
              if (remote) { CFG = cfg; cfg.you = (await knownAccount()) || ZERO; }
              await chainStart({ ...cfg, unlocked: cfg.unlocked ?? !remote, drivable: cfg.drivable ?? !remote });
            }
          }
        } catch {
          if (poolQ) { poolMiss = true; setTimeout(() => toast('That coin is not on this market.', 'var(--text)'), 400); }
        }
        if (!CH && remote && !poolQ) setTimeout(() => toast("Can't reach the game server. Showing a replay of a real launch week.", 'var(--text)'), 400);
      }
      if (!CH && !poolMiss && QP.get('sc') && SC[QP.get('sc')!]) S.sc = QP.get('sc')!;
      if (CH) { restart(CH.t); S.playing = CH.playing; const sd = QP.get('side'); if (sd === 'hold' || sd === 'break') { S.side = sd; S.role = 'trader'; } } // a home card's Hold/Break
      else if (!poolMiss) {
        const CASE: Record<string, string> = { awake: 'awake morning', open: 'bets open', paused: 'bets paused', final: 'final 6 hours', wild: 'wild day settles', over: 'Week over', sheet: 'awake morning' };
        const q = CASE[QP.get('case') || ''], c = q && cases().find(([l]) => l.includes(q));
        restart(c ? c[1] : openCase()); if (QP.has('pause') && !S.ended) S.playing = false;
        if (QP.get('case') === 'sheet') { S.side = 'break'; S.mine.unshift({ t: S.t, day: dayOf(S.t), side: 'hold', amt: 50 }); S.bal -= 50; if (innerWidth <= 900) S.sheet = true; }
      } else S.playing = false;
      setReady(true); emit();
      const loop = (now: number) => { const dt = Math.max(0, Math.min(0.1, (now - last) / 1000)); last = now; frame(dt, now); raf = requestAnimationFrame(loop); };
      raf = requestAnimationFrame(loop);
      if (!QP.has('quiet')) setTimeout(() => { let seen = false; try { seen = localStorage.getItem('hob-read-intro') === '1'; localStorage.setItem('hob-read-intro', '1'); } catch { /* storage blocked */ }
        if (!seen && !S.ended) toast('New here? Read a day in 3 steps.', 'var(--text)', 'intro', { label: 'Show me', fn: () => { S.info = 'read'; emit(); } }, 9000); }, 1200);
    })();
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') closeAll(); };
    addEventListener('keydown', key);
    return () => { cancelAnimationFrame(raf); removeEventListener('keydown', key); };
  }, []);
  const m = ready ? mood() : 'calm';
  useEffect(() => { if (document.documentElement.dataset.mood !== m) document.documentElement.dataset.mood = m; }, [m]);
  const setView = (v: 'today' | 'week') => { if (S.ended && v === 'today') return; S.view = v; resetChartScale(); emit(); };
  return (
    <>
      {['calm', 'awake', 'out', 'final', 'over'].map(k => <div key={k} className="sky" data-m={k} />)}<div className="fx" />
      <div className="wrap">
        <DemoBar />
        <Header />
        <div className="grid">
          <div className="main">
            <section className="card" aria-label="Today">
              {ready && <Score />}
              <div className="chead"><div className="ctitle"><b>{sc().ticker} price</b><span>{S.view === 'week' ? 'since launch' : "change since today's open"}{CH?.priceUSD ? <> · <b className="num">${fmtPrice(CH.priceUSD)}</b></> : null}</span></div><span className="ro" id="ro" /><div className="seg" id="view"><button aria-pressed={S.view === 'today'} onClick={() => setView('today')}>Today</button><button aria-pressed={S.view === 'week'} onClick={() => setView('week')}>Week</button></div></div>
              <div className="chartbox">{ready && <Chart roId="ro" />}</div>
              {S.view === 'today' && <div className="legend"><span><i className="lg-c" />18:00 bets close; the average after it decides</span></div>}
              {ready && <Week />}
            </section>
            <How where="ph" />
            {ready && <Feed />}
          </div>
          <div className="col">
            <aside className="card slip desk" id="slipDesk" aria-label="Your action">{ready && <Slip where="desk" />}</aside>
            <How where="dk" />
          </div>
        </div>
      </div>
      {ready && <PhoneBar />}
      <div className={`scrim${S.sheet || S.info || S.result ? ' on' : ''}`} id="scrim" onClick={closeAll} />
      <div className={`card slip sheet${S.sheet ? ' on' : ''}`} id="sheet" role="dialog" aria-label="Your action">{ready && <Slip where="sheet" />}</div>
      {ready && <Settle />}
      {ready && <Result />}
      {ready && <Info />}
      <Toasts />
      <ConnectSheet open={connectOpen} cfg={CFG} onClose={() => setConnectOpen(false)} onConnected={() => location.reload()} />
    </>
  );
}
