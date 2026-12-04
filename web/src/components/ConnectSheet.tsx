'use client';
/* Connect (design pick A, "One wallet", design/options-connect-launch.html): the chain is named first, the wallet
   this browser used last is the one button, and the other installed wallets sit under "Other wallets". */
import { useEffect, useState } from 'react';
import { connectWallet, type ChainConfig } from '@/engine/chain';
import { discoverWallets, lastWalletRdns, INSTALL, type Wallet } from '@/engine/wallets';
import { setAccount } from '@/engine/session';

const SWITCH = 'Your wallet couldn’t switch to this network. Turn on testnets in its settings, then tap Connect again.';

export function ConnectSheet({ open, cfg, onClose, onConnected }: {
  open: boolean;
  cfg: ChainConfig | null;
  onClose: () => void;
  onConnected: (address: string) => void;
}) {
  const [wallets, setWallets] = useState<Wallet[] | null>(null);
  const [asking, setAsking] = useState('');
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

  // the wallet this browser used last goes first; with one wallet, that is the only choice
  const ordered = [...(wallets ?? [])].sort((a, b) => Number(b.rdns === lastWalletRdns()) - Number(a.rdns === lastWalletRdns()));
  const primary = ordered[0];
  const others = ordered.slice(1);
  const network = cfg?.network ? `${cfg.network}${cfg.chainId ? ` · chain ${cfg.chainId}` : ''}` : 'Test network';

  const connect = async (w: Wallet) => {
    setAsking(w.rdns); setErr('');
    try {
      const a = await connectWallet(cfg, w);
      if (!a) { setErr('That wallet gave no account. Unlock it and try again.'); setAsking(''); return; }
      setAccount(a);
      onConnected(a);
    } catch (e: unknown) {
      const code = (e as { code?: number })?.code;
      setErr(code === 4001 ? 'You cancelled it in your wallet.' : SWITCH);
      setAsking('');
    }
  };

  return (
    <div className="hx-scrim" onClick={() => { if (!asking) onClose(); }}>
      <div className="hx-sheet" role="dialog" aria-modal="true" aria-labelledby="cs-title" onClick={e => e.stopPropagation()}>
        <div className="hx-grab" />
        <div className="hx-sheet-h">
          <h2 id="cs-title">Connect</h2>
          <button type="button" className="hx-x" aria-label="Close" onClick={onClose} disabled={!!asking}>×</button>
        </div>
        <p className="hx-net"><span className="hx-live" />{network}</p>

        {wallets === null && <p className="hx-muted">Looking for wallets…</p>}

        {wallets && primary && (
          <>
            <button type="button" className="hx-cta" disabled={!!asking} onClick={() => void connect(primary)}>
              {asking === primary.rdns ? 'Waiting for approval…' : `Connect with ${primary.name}`}
            </button>
            <p className="hx-muted hx-small">{primary.rdns === lastWalletRdns() ? 'Last used in this browser.' : 'Installed in this browser.'} Your keys stay in your wallet.</p>
            {others.length > 0 && (
              <details className="hx-others">
                <summary>Other wallets ({others.length})</summary>
                {others.map(w => (
                  <button key={w.rdns} type="button" className="hx-other" disabled={!!asking} onClick={() => void connect(w)}>
                    {w.icon ? <img src={w.icon} alt="" width={24} height={24} /> : <span className="hx-letter">{w.name.slice(0, 1)}</span>}
                    <span>{asking === w.rdns ? 'Waiting…' : w.name}</span>
                  </button>
                ))}
              </details>
            )}
          </>
        )}

        {wallets && !primary && (
          <div className="hx-none">
            <p className="hx-muted">No wallet found in this browser. Install one, then reload this page.</p>
            <div className="hx-installs">
              {INSTALL.map(i => <a key={i.name} href={i.href} target="_blank" rel="noreferrer">Get {i.name}</a>)}
            </div>
          </div>
        )}

        {err && <p className="hx-err" role="alert">{err}</p>}
      </div>
    </div>
  );
}
