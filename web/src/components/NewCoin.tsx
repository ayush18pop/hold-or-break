'use client';
/* Launch a coin (design pick 1, "Ticket", design/options-connect-launch.html): the amount is the hero, the review is
   rows on the same screen, details fold away, one button at the thumb. Deploys a FaucetToken and opens its v4 pool
   against the existing hook (starts the week). No new Solidity. */
import { useEffect, useState } from 'react';
import { type ChainConfig, connectWallet } from '@/engine/chain';
import { depositSides, launchCoin, usdcBalance } from '@/engine/launch';
import { bootAccount, useAccount } from '@/engine/session';
import { Nav } from './Nav';
import { MarketCard, type Market } from './MarketCard';
import { Sky } from './ui';
import { ConnectSheet } from './ConnectSheet';

const BASE = (process.env.NEXT_PUBLIC_CONFIG_URL || '').replace(/\/config\/?(\?.*)?$/, '');
const SWITCH = 'Your wallet couldn’t switch to this network. Turn on testnets in its settings, then tap Launch again.';

const Tick = () => <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>;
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

  const TX = [
    { k: 'Deploying', l: `Deploy ${sym}` }, { k: 'Minting', l: `Mint ${sym} for the pool` }, { k: 'Approving', l: 'Approve both tokens' },
    { k: 'Opening', l: 'Open the pool at $1' }, { k: 'Depositing', l: 'Deposit both sides' }, { k: 'Registering', l: 'Register the market' },
  ];
  const at = TX.findIndex(x => step.startsWith(x.k)), cur = phase === 'live' ? TX.length : at;
  const preview: Market = { which: 'preview', ticker: sym, day: 0, hod: 0, phase: 'open', move: 1, inside: true, chance: null, hold: 0, brk: 0, payHold: 1, payBreak: 1, closesInHours: 18, lpsPaid: 0, results: [], priceUSD: 1 };
  const done1 = !!name.trim() && !!ticker.trim(), done2 = usdc > 0 && (bal == null || usdc <= bal);

  return (
    <div className="hx-page v7">
      <Sky />
      <Nav active="pool" onConnect={() => setSheet(true)} net={cfg?.network} />
      <main className="np7">
        <div className="np7-form">
          <a className="back7" href="/">← Markets</a>
          <h1>{phase === 'live' ? <>{sym} is live</> : 'Launch a coin'}</h1>
          <p className="lede">{phase === 'live' ? <>Day 1 of 7 is open. You locked {money(sides.usdc)} test USDC, and the pool holds the same value of {sym}.</> : 'A 7-day Hold or Break. You lock test USDC, and the pool starts at $1.'}</p>

          {phase !== 'live' && <ol className="steps7">
            <li className={done1 ? 'ok' : 'on'}>
              <span className="no" aria-hidden="true">{done1 ? <Tick /> : 1}</span>
              <div><h2>Name your coin</h2>
                <div className="hx-fields">
                  <label>Name<input value={name} maxLength={32} placeholder="Frog Token" disabled={phase === 'go'} onChange={e => setName(e.target.value)} /></label>
                  <label>Ticker<input value={ticker} maxLength={10} placeholder="FROG" disabled={phase === 'go'} onChange={e => setTicker(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} /></label>
                </div>
              </div>
            </li>
            <li className={done1 && done2 ? 'ok' : done1 ? 'on' : ''}>
              <span className="no" aria-hidden="true">{done1 && done2 ? <Tick /> : 2}</span>
              <div><h2>Lock liquidity</h2>
                <label className="hx-amount amt7">
                  <div><b>$</b><input inputMode="decimal" aria-label="test USDC to lock" disabled={phase === 'go'} value={Number.isFinite(usdc) ? String(usdc) : ''}
                    onChange={e => { setTouched(true); const n = Number(e.target.value.replace(/[^0-9.]/g, '')); setUsdc(Number.isFinite(n) ? n : 0); }} /></div>
                  <small>test USDC{you && bal != null ? <> · balance <span className="num">{money(bal)}</span></> : ''}</small>
                </label>
                <dl className="hx-rows">
                  <div><dt>You also lock</dt><dd className="num">{money(sides.usdc)} {sym} at $1</dd></div>
                  <div><dt>Pool</dt><dd>full range, 0.30% fee</dd></div>
                  <div><dt>On this testnet</dt><dd>a day is {dayMin} min</dd></div>
                </dl>
              </div>
            </li>
            <li className={phase === 'go' ? 'on' : ''}>
              <span className="no" aria-hidden="true">3</span>
              <div><h2>Deploy</h2>
                {phase === 'go' ? <ul className="tx7">{TX.map((x, i) => <li key={x.k} className={i < cur ? 'ok' : i === cur ? 'on' : ''}><span aria-hidden="true">{i < cur ? <Tick /> : i === cur ? <i className="spin" /> : null}</span>{x.l}</li>)}</ul>
                  : <p className="hx-muted">Your wallet asks a few times: the token, the pool, then both deposits.</p>}
              </div>
            </li>
          </ol>}

          <div className="hx-pin">
            {phase === 'live' ? <><a className="btn-p" href={`/launch?pool=${poolId}`}>Open {sym}</a><a className="btn-t" href="/">Back to the markets</a></>
              : <button type="button" className="btn-p" disabled={disabled} onClick={() => void go()}>{phase === 'go' && <i className="spin" aria-hidden="true" />}{cta}</button>}
            {step && phase !== 'go' && <p className="hx-muted hx-small">{step}</p>}
            {err && <p key={err} className="hx-err shake" role="alert">{err}</p>}
          </div>
        </div>
        <aside className="np7-prev" aria-label="Preview of your market">
          <p className="lbl">{phase === 'live' ? 'Your market' : 'Preview'}</p>
          <MarketCard m={preview} path={{ day: 0, pts: [[0, 1], [0.2, 1]], lo: 0.98, hi: 1.02 }} preview />
          <p className="hx-muted hx-small">This is the card people see on Markets. Odds fill in as bets arrive.</p>
        </aside>
      </main>
      <ConnectSheet open={sheet} cfg={cfg} onClose={() => setSheet(false)} onConnected={() => setSheet(false)} />
    </div>
  );
}
