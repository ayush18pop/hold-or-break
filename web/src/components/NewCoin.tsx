'use client';
/* Initialize a pool: deploy one FaucetToken from the browser, open a v4 pool with the existing hook,
   and deposit both sides (the new token and the faucet's test USDC). No new Solidity. */
import { useEffect, useState } from 'react';
import { knownAccount, type ChainConfig } from '@/engine/chain';
import { depositSides, launchCoin, usdcBalance } from '@/engine/launch';
import { Nav } from './Nav';
import { ConnectSheet } from './ConnectSheet';

const BASE = (process.env.NEXT_PUBLIC_CONFIG_URL || '').replace(/\/config\/?(\?.*)?$/, '');
const SWITCH = 'Your wallet couldn’t switch to Unichain Sepolia. Turn on testnets in its settings, then tap again.';

function money(n: number) {
  if (!Number.isFinite(n)) return '0';
  return n >= 100 ? n.toLocaleString('en-US', { maximumFractionDigits: 0 }) : n.toLocaleString('en-US', { maximumFractionDigits: 2 });
}

export default function NewCoin() {
  const [cfg, setCfg] = useState<ChainConfig | null>(null);
  const [you, setYou] = useState<string | null>(null);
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
    if (!BASE) return;
    let on = true;
    void fetch(`${BASE}/config`).then(r => r.json()).then(c => { if (on) setCfg(c); }).catch(() => {});
    void knownAccount().then(a => { if (on) setYou(a); });
    return () => { on = false; };
  }, []);

  useEffect(() => {
    if (!cfg?.rpc || !you) return;
    let on = true;
    const read = () => usdcBalance(cfg.rpc!, cfg.dep.usdc, you).then(n => { if (!on) return; setBal(n); if (!touched) setUsdc(n > 0 ? Math.min(1000, Math.floor(n)) : 0); }).catch(() => {});
    void read();
    const id = setInterval(read, 4000);
    return () => { on = false; clearInterval(id); };
  }, [cfg, you, touched]);

  const sym = (ticker || 'TOKEN').toUpperCase();
  const sides = depositSides(usdc);
  const daySec = (cfg?.hour || 25) * 24;
  const dayLine = daySec === 600 ? 'a day is 10 min' : `a day is ${Math.round(daySec / 60)} min`;
  const broke = you != null && bal != null && bal < 1;

  const fund = async () => {
    if (!cfg?.faucet || !you) return;
    setFunding(true); setErr('');
    try {
      const r = await fetch(cfg.faucet, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ address: you }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) setErr(j.error || 'The faucet said no. Try again in a minute.');
      else {
        setStep('Test USDC is on the way.');
        for (let i = 0; i < 8; i++) {
          await new Promise(res => setTimeout(res, 1500));
          const n = await usdcBalance(cfg.rpc!, cfg.dep.usdc, you).catch(() => 0);
          setBal(n);
          if (n >= 1) { if (!touched) setUsdc(Math.min(1000, Math.floor(n))); break; }
        }
      }
    } catch { setErr('The faucet is offline.'); }
    setFunding(false);
  };

  const go = async () => {
    setErr('');
    if (!you) { setSheet(true); return; }
    if (!cfg) return;
    if (broke) { await fund(); return; }
    if (!name.trim() || !ticker.trim() || usdc <= 0) return;
    setPhase('go');
    setStep('Check the wallet. Several confirms: the token, then the pool, then both deposits.');
    try {
      const { connectWallet } = await import('@/engine/chain');
      await connectWallet(cfg);
      const id = await launchCoin(cfg, you, name.trim(), sym, usdc, setStep);
      setPoolId(id);
      setPhase('live');
      setStep('The week started. Both sides are in the pool.');
    } catch (e: unknown) {
      const code = (e as { code?: number })?.code;
      const msg = e instanceof Error ? e.message : 'The wallet refused it.';
      setErr(code === 4001 ? 'You cancelled it in your wallet.' : /switch|4902|chain/i.test(msg) ? SWITCH : msg);
      setPhase('form');
    }
  };

  return (
    <div className="home wrap">
      <Nav active="pool" you={you} busy={phase === 'go'} onConnect={() => setSheet(true)} />
      <main className="ticket">
        <a className="nc-back" href="/">Markets</a>
        <h1>Initialize a pool</h1>
        <p className="cs-fact">{phase === 'live' ? 'The week started. Bets are open.' : 'Deploys a test token and opens its Uniswap pool against test USDC. The hook starts the week.'}</p>
        {phase !== 'live' && (
          <div className="nc-fields">
            <label>Name<input value={name} maxLength={32} placeholder="Name" disabled={phase === 'go'} onChange={e => setName(e.target.value)} /></label>
            <label>Ticker<input value={ticker} maxLength={10} placeholder="TICKER" disabled={phase === 'go'} onChange={e => setTicker(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} /></label>
          </div>
        )}
        <div className="nc-legs" aria-label="Both sides of the pool">
          <label className="nc-leg">
            <span>You deposit</span>
            <b className="num">{phase === 'live' ? money(sides.usdc) : null}
              {phase !== 'live' && <input inputMode="decimal" aria-label="test USDC to deposit" disabled={phase === 'go'} value={Number.isFinite(usdc) ? String(usdc) : ''} onChange={e => { setTouched(true); const n = Number(e.target.value.replace(/[^0-9.]/g, '')); setUsdc(Number.isFinite(n) ? n : 0); }} />}
            </b>
            <small>test USDC · the faucet token</small>
          </label>
          <label className="nc-leg">
            <span>The pool takes</span>
            <b className="num">{money(sides.token)}</b>
            <small>{sym} · the other side, at $1</small>
          </label>
        </div>
        <div className="nc-rows">
          <div><span>Quote</span><b>test USDC</b></div>
          <div><span>On this testnet</span><b>{dayLine}</b></div>
        </div>
        {you && bal != null && <p className="cs-fact">You have {money(bal)} test USDC.</p>}
        <details className="nc-details">
          <summary>Details</summary>
          <p>Full range. Fee 0.30%. The pool starts at $1, so the two deposits match. Day 1’s band uses 2%. No sponsorship. You can bet on it like any other launch.</p>
        </details>
        <div className="nc-pin">
          {phase === 'live' ? <a className="cta h" href={`/launch?pool=${poolId}`}>Open {sym}</a>
            : <button type="button" className="cta n" disabled={phase === 'go' || funding || (!!you && !broke && (!name.trim() || !ticker.trim() || usdc <= 0))} onClick={() => void go()}>
              {!you ? 'Connect to initialize' : broke ? (funding ? 'Sending test USDC…' : 'Get test funds') : phase === 'go' ? `Initializing ${sym}…` : `Initialize ${sym}`}
            </button>}
          {step && phase !== 'form' && <p className="cs-fact">{step}</p>}
          {err && <p className="cs-err">{err}</p>}
        </div>
      </main>
      <ConnectSheet open={sheet} cfg={cfg} onClose={() => setSheet(false)} onConnected={a => { setYou(a); setSheet(false); }} />
    </div>
  );
}
