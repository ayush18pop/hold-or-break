'use client';
/* The header's wallet control: "Connect wallet" when nobody is connected; otherwise the address with a menu
   (copy, disconnect). Shared by every page. */
import { useEffect, useRef, useState } from 'react';
import { short } from '@/engine/chain';
import { useAccount, forgetWallet } from '@/engine/session';
import { walletName } from '@/engine/wallets';

export function WalletButton({ onConnect, onDisconnect }: { onConnect: () => void; onDisconnect?: () => void }) {
  const account = useAccount();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const outside = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    addEventListener('mousedown', outside);
    addEventListener('keydown', esc);
    return () => { removeEventListener('mousedown', outside); removeEventListener('keydown', esc); };
  }, [open]);

  if (!account) return <button type="button" className="hx-connect" onClick={onConnect}>Connect<span className="cw2"> wallet</span></button>;

  return (
    <div className="hx-wallet" ref={ref}>
      <button type="button" className="hx-acct" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(o => !o)}>
        <span className="hx-dot" aria-hidden="true" />{short(account)}
      </button>
      {open && (
        <div className="hx-menu" role="menu">
          <div className="hx-menu-h"><b>{walletName()}</b><span className="hx-mono">{account}</span></div>
          <button type="button" role="menuitem" onClick={async () => {
            await navigator.clipboard?.writeText(account).catch(() => {});
            setCopied(true); setTimeout(() => setCopied(false), 1500);
          }}>{copied ? 'Copied' : 'Copy address'}</button>
          <button type="button" role="menuitem" className="hx-danger" onClick={() => { setOpen(false); forgetWallet(); onDisconnect?.(); }}>Disconnect</button>
        </div>
      )}
    </div>
  );
}
