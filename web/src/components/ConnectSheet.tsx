'use client';
/* Connect a wallet: every wallet this browser has (EIP-6963), one tap each. No account or project ID needed. */
import { useEffect, useState } from 'react';
import { connectWallet, discoverWallets, type ChainConfig, type Wallet } from '@/engine/chain';
import { INSTALL } from '@/engine/wallets';

const SWITCH = 'Your wallet couldn’t switch to this network. Turn on testnets in its settings, then tap the wallet again.';

export function ConnectSheet({ open, cfg, onClose, onConnected }: {
  open: boolean;
  cfg: ChainConfig | null;
  onClose: () => void;
  onConnected: (address: string) => void;
}) {
  const [wallets, setWallets] = useState<Wallet[] | null>(null);
  const [asking, setAsking] = useState(''); // rdns of the wallet we are waiting on
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!open) return;
    let on = true;
    setErr(''); setAsking(''); setWallets(null);
    void discoverWallets(400).then(w => { if (on) setWallets(w); });
    return () => { on = false; };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !asking) onClose(); };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [open, asking, onClose]);

  if (!open) return null;

  const connect = async (w: Wallet) => {
    setAsking(w.rdns); setErr('');
    try {
      const a = await connectWallet(cfg, w);
      if (!a) { setErr('That wallet gave no account. Unlock it and try again.'); setAsking(''); return; }
      onConnected(a);
    } catch (e: unknown) {
      const code = (e as { code?: number })?.code;
      setErr(code === 4001 ? 'You cancelled it in your wallet.' : SWITCH);
      setAsking('');
    }
  };

  const none = wallets !== null && wallets.length === 0;
  return (
    <div className="cs-scrim" onClick={() => { if (!asking) onClose(); }}>
      <div className="cs-sheet" role="dialog" aria-modal="true" aria-labelledby="cs-title" onClick={e => e.stopPropagation()}>
        <div className="cs-grab" />
        <h2 id="cs-title">Connect a wallet</h2>
        <p className="cs-fact">{cfg?.network ? `${cfg.network}${cfg.chainId ? ` · chain ${cfg.chainId}` : ''}` : 'Test network'} · test funds only</p>

        {wallets === null && <p className="cs-fact">Looking for wallets…</p>}

        {wallets && wallets.length > 0 && (
          <div className="cs-list">
            {wallets.map(w => (
              <button key={w.rdns} type="button" className="cs-row cs-pick" disabled={!!asking} onClick={() => void connect(w)}>
                {w.icon ? <img className="cs-ico" src={w.icon} alt="" width={36} height={36} /> : <span className="cs-mark">{w.name.slice(0, 1)}</span>}
                <div><b>{w.name}</b><span>{asking === w.rdns ? 'Waiting for approval…' : 'Installed in this browser'}</span></div>
              </button>
            ))}
          </div>
        )}

        {none && (
          <div className="cs-none">
            <p className="cs-fact">No wallet found in this browser. Install one, then reload this page.</p>
            <div className="cs-installs">
              {INSTALL.map(i => <a key={i.name} className="cs-quiet-link" href={i.href} target="_blank" rel="noreferrer">Get {i.name}</a>)}
            </div>
          </div>
        )}

        {err && <p className="cs-err" role="alert">{err}</p>}
        {wallets && wallets.length > 0 && <p className="cs-fact">Your keys stay in your wallet. The site only asks it to sign.</p>}
        <button type="button" className="cs-quiet" onClick={onClose} disabled={!!asking}>Not now</button>
      </div>
    </div>
  );
}
