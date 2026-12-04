'use client';
/* The site header on every page (design/DESIGN-v7.md, S7): logo, the three links with a pill that slides to the link
   under the pointer and rests on the current page, the network as a quiet chip, and the wallet control.
   `children` goes before the wallet (the launch page puts its balance and Live chip there). */
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { WalletButton } from './WalletButton';
import { CoinMark } from './ui';

const LINKS = [
  { href: '/', id: 'markets', label: 'Markets' },
  { href: '/sim', id: 'sim', label: 'Simulator' },
  { href: '/new', id: 'pool', label: 'Launch a coin' },
] as const;

export function Nav({ active, onConnect, onDisconnect, net, children, wallet = true }: {
  active?: 'markets' | 'sim' | 'pool'; onConnect: () => void; onDisconnect?: () => void; net?: string; children?: ReactNode; wallet?: boolean;
}) {
  const box = useRef<HTMLElement>(null), [pill, setPill] = useState<{ x: number; w: number } | null>(null), [hover, setHover] = useState<string | null>(null);
  const target = hover ?? active ?? null;
  useLayoutEffect(() => {
    const el = target ? box.current?.querySelector<HTMLElement>(`[data-id="${target}"]`) : null;
    setPill(el ? { x: el.offsetLeft, w: el.offsetWidth } : null);
  }, [target]);
  const chain = net?.replace(/\s*\(local fork\)/i, '');
  return (
    <header className="hx-nav nav7">
      <a className="logo7" href="/" aria-label="Hold or Break, home"><CoinMark size={22} /><span>Hold or Break</span></a>
      <nav ref={box} className="links7" aria-label="Site" onPointerLeave={() => setHover(null)}>
        {pill && <i className="pill" style={{ transform: `translateX(${pill.x}px)`, width: pill.w }} aria-hidden="true" />}
        {LINKS.map(l => <a key={l.id} data-id={l.id} href={l.href} aria-current={active === l.id ? 'page' : undefined} onPointerEnter={() => setHover(l.id)}>{l.label}</a>)}
      </nav>
      <span className="hx-grow" />
      {chain && <span className="net7" title={net}><i />{chain}</span>}
      {children}
      {wallet && <WalletButton onConnect={onConnect} onDisconnect={onDisconnect} />}
    </header>
  );
}
