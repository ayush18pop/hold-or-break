'use client';
import { useEffect, useState } from 'react';
import { connectWallet, hasWallet, type ChainConfig } from '@/engine/chain';
import { walletLabel } from '@/engine/launch';

type Mode = 'ask' | 'pending' | 'wrongnet' | 'refused' | 'nowallet';

const SWITCH = 'Your wallet couldn’t switch to Unichain Sepolia. Turn on testnets in its settings, then tap again.';

export function ConnectSheet({ open, cfg, onClose, onConnected }: {
  open: boolean;
  cfg: ChainConfig | null;
  onClose: () => void;
  onConnected: (address: string) => void;
}) {
  const [mode, setMode] = useState<Mode>('ask');
  useEffect(() => { if (open) setMode(hasWallet() ? 'ask' : 'nowallet'); }, [open]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && mode !== 'pending') onClose(); };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [open, mode, onClose]);
  if (!open) return null;
  const go = async () => {
    if (!cfg) return;
    if (!hasWallet()) { setMode('nowallet'); return; }
    setMode('pending');
    try {
      const a = await connectWallet(cfg);
      if (!a) { setMode('nowallet'); return; }
      onConnected(a);
    } catch (err: unknown) {
      const code = (err as { code?: number })?.code;
      setMode(code === 4001 ? 'refused' : 'wrongnet');
    }
  };
  return (
    <div className="cs-scrim" onClick={() => { if (mode !== 'pending') onClose(); }}>
      <div className="cs-sheet" role="dialog" aria-modal="true" aria-labelledby="cs-title" onClick={e => e.stopPropagation()}>
        <div className="cs-grab" />
        <h2 id="cs-title">Connect</h2>
        <p className="cs-fact">Unichain Sepolia · chain 1301</p>
        {mode === 'nowallet' ? (
          <p className="cs-err">No wallet in this browser. Install Rabby or MetaMask, then come back.</p>
        ) : (
          <div className="cs-row">
            <span className="cs-mark">{walletLabel().slice(0, 1)}</span>
            <div><b>{walletLabel()}</b><span>{mode === 'pending' ? 'Waiting for approval…' : 'Last used in this browser'}</span></div>
          </div>
        )}
        {mode === 'wrongnet' && <p className="cs-err">{SWITCH}</p>}
        {mode === 'refused' && <p className="cs-err">You cancelled it in your wallet.</p>}
        {mode !== 'nowallet' && (
          <button type="button" className="cta n" disabled={mode === 'pending' || !cfg} onClick={() => void go()}>
            {mode === 'pending' ? 'Waiting…' : mode === 'wrongnet' ? 'Try again' : 'Continue'}
          </button>
        )}
        {mode === 'ask' && <button type="button" className="cs-quiet" onClick={() => setMode('nowallet')}>I don’t have a wallet</button>}
      </div>
    </div>
  );
}
