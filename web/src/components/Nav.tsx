'use client';
import { short } from '@/engine/chain';

const LINKS = [
  { href: '/', id: 'markets', label: 'Markets' },
  { href: '/sim', id: 'sim', label: 'Simulator' },
  { href: '/new', id: 'pool', label: 'New pool' },
] as const;

export function Nav({ active, you, onConnect, busy }: {
  active: 'markets' | 'sim' | 'pool';
  you?: string | null;
  onConnect?: () => void;
  busy?: boolean;
}) {
  return (
    <header className="site-nav">
      <a className="logo" href="/" aria-label="Hold or Break, home"><i />Hold or Break</a>
      <nav className="site-links" aria-label="Site">
        {LINKS.map(l => (
          <a key={l.id} href={l.href} aria-current={active === l.id ? 'page' : undefined}>{l.label}</a>
        ))}
      </nav>
      <span className="sp" />
      {you ? <span className="wallet"><span className="dot" />{short(you)}</span>
        : onConnect ? <button type="button" className="wallet connect" disabled={busy} onClick={onConnect}>{busy ? 'Connecting…' : 'Connect'}</button> : null}
    </header>
  );
}
