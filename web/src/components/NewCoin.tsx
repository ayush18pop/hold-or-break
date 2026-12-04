'use client';
/* Launch a coin (design pick 1, "Ticket", design/options-connect-launch.html): the amount is the hero, the review is
   rows on the same screen, details fold away, one button at the thumb. Deploys a FaucetToken and opens its v4 pool
   against the existing hook (starts the week). No new Solidity. */
import { useEffect, useState } from 'react';
import { type ChainConfig, connectWallet } from '@/engine/chain';
import { depositSides, launchCoin, usdcBalance } from '@/engine/launch';
import { bootAccount, useAccount } from '@/engine/session';
import { Nav } from './Nav';
import { ConnectSheet } from './ConnectSheet';

const BASE = (process.env.NEXT_PUBLIC_CONFIG_URL || '').replace(/\/config\/?(\?.*)?$/, '');
const SWITCH = 'Your wallet couldn’t switch to this network. Turn on testnets in its settings, then tap Launch again.';

const money = (n: number) => (!Number.isFinite(n) ? '0' : n.toLocaleString('en-US', { maximumFractionDigits: n >= 100 ? 0 : 2 }));

export default function NewCoin() {
  const [cfg, setCfg] = useState<ChainConfig | null>(null);
  const you = useAccount();
  const [bal, setBal] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [ticker, setTicker] = useState('');
  const [usdc, setUsdc] = useState(1000);
  const [touched, setTouched] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [phase, setPhase] = useState<'form' | 'go' | 'live'>('form');
  const [step, setStep] = useState('');
  const [err, setErr] = useState('');
  const [poolId, setPoolId] = useState('');
  const [funding, setFunding] = useState(false);

  useEffect(() => {
    void bootAccount();
    if (!BASE) return;
    let on = true;
    void fetch(`${BASE}/config`).then(r => r.json()).then(c => { if (on) setCfg(c); }).catch(() => {});
    return () => { on = false; };
  }, []);

  useEffect(() => {
    if (!cfg?.rpc || !you) return;
    let on = true;
    const read = () => usdcBalance(cfg.rpc!, cfg.dep.usdc, you).then(n => {
      if (!on) return; setBal(n);
      if (!touched) setUsdc(n > 0 ? Math.min(1000, Math.floor(n)) : 1000);
    }).catch(() => {});
    void read();
    const id = setInterval(read, 4000);
    return () => { on = false; clearInterval(id); };
  }, [cfg, you, touched]);

  const sym = (ticker || 'TOKEN').toUpperCase();
  const sides = depositSides(usdc);
  const dayMin = Math.round(((cfg?.hour || 25) * 24) / 60);
  const broke = !!you && bal != null && bal < 1;
  const ready = !!name.trim() && !!ticker.trim() && usdc > 0;

  const fund = async () => {
    if (!cfg?.faucet || !you) return;
    setFunding(true); setErr('');
    try {
      const r = await fetch(cfg.faucet, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ address: you }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) setErr(j.error || 'The faucet said no. Try again in a minute.');
      else {
        setStep('Test funds are on the way.');
        for (let i = 0; i < 8; i++) {
          await new Promise(res => setTimeout(res, 1500));
          const n = await usdcBalance(cfg.rpc!, cfg.dep.usdc, you).catch(() => 0);
          setBal(n);
          if (n >= 1) { if (!touched) setUsdc(Math.min(1000, Math.floor(n))); break; }
        }
        setStep('');
      }
    } catch { setErr('The faucet is offline.'); }
    setFunding(false);
  };

  const go = async () => {
    setErr('');
    if (!you) { setSheet(true); return; }
    if (!cfg) { setErr('The game server isn’t reachable, so there is no chain to launch on.'); return; }
    if (broke) { await fund(); return; }
    if (!ready) return;
    setPhase('go');
    setStep('Check your wallet. Several confirmations: the token, the pool, then both deposits.');
    try {
      await connectWallet(cfg);
      const id = await launchCoin(cfg, you, name.trim(), sym, usdc, setStep);
      setPoolId(id);
      setPhase('live');
      setStep('');
    } catch (e: unknown) {
      const code = (e as { code?: number })?.code;
      const msg = e instanceof Error ? e.message : 'The wallet refused it.';
      setErr(code === 4001 ? 'You cancelled it in your wallet.' : /switch|4902|chain/i.test(msg) ? SWITCH : msg);
      setPhase('form'); setStep('');
    }
  };

  const cta = !you ? 'Connect wallet'
    : funding ? 'Sending test funds…'
    : broke ? 'Get test funds'
    : phase === 'go' ? `Launching ${sym}…`
    : `Launch ${sym}`;
  const disabled = funding || phase === 'go' || (!!you && !broke && !ready);

  if (phase === 'live') return (
    <div className="hx-page">
      <Nav active="pool" onConnect={() => setSheet(true)} />
      <main className="hx-ticket is-live">
        <p className="hx-eyebrow">Week started</p>
        <h1>{sym} is live</h1>
        <p className="hx-lede">Day 1 of 7 is open. You locked {money(sides.usdc)} test USDC, and the pool holds the same value of {sym}.</p>
        <a className="hx-cta" href={`/launch?pool=${poolId}`}>Open {sym}</a>
        <a className="hx-text" href="/">Back to the markets</a>
      </main>
    </div>
  );

  return (
    <div className="hx-page">
      <Nav active="pool" onConnect={() => setSheet(true)} />
      <main className="hx-ticket">
        <a className="hx-back" href="/">← Markets</a>
        <h1>Launch a coin</h1>
        <p className="hx-lede">A 7-day Hold or Break. You lock USDC, and the pool starts at $1.</p>

        <div className="hx-fields">
          <label>Name<input value={name} maxLength={32} placeholder="Frog Token" disabled={phase === 'go'} onChange={e => setName(e.target.value)} /></label>
          <label>Ticker<input value={ticker} maxLength={10} placeholder="FROG" disabled={phase === 'go'} onChange={e => setTicker(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} /></label>
        </div>

        <label className="hx-amount">
          <span>You lock</span>
          <div>
            <b>$</b>
            <input inputMode="decimal" aria-label="test USDC to lock" disabled={phase === 'go'} value={Number.isFinite(usdc) ? String(usdc) : ''}
              onChange={e => { setTouched(true); const n = Number(e.target.value.replace(/[^0-9.]/g, '')); setUsdc(Number.isFinite(n) ? n : 0); }} />
          </div>
          <small>test USDC{you && bal != null ? ` · balance ${money(bal)}` : ''}</small>
        </label>

        <dl className="hx-rows">
          <div><dt>You also get</dt><dd>{sym} for the other side, at $1</dd></div>
          <div><dt>Quote</dt><dd>test USDC</dd></div>
          <div><dt>This testnet</dt><dd>a day is {dayMin} min</dd></div>
        </dl>

        <details className="hx-details">
          <summary>Details</summary>
          <p>Full-range pool, fee 0.30%. The hook starts the clock when the pool opens. Day 1’s band is ±2% around the start price. Anyone can bet on it like any other launch.</p>
        </details>

        <div className="hx-pin">
          <button type="button" className="hx-cta" disabled={disabled} onClick={() => void go()}>{cta}</button>
          {step && <p className="hx-muted hx-small">{step}</p>}
          {err && <p className="hx-err" role="alert">{err}</p>}
        </div>
      </main>
      <ConnectSheet open={sheet} cfg={cfg} onClose={() => setSheet(false)} onConnected={() => setSheet(false)} />
    </div>
  );
}
