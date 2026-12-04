'use client';
import { WalletButton } from './WalletButton';

const LINKS = [
  { href: '/', id: 'markets', label: 'Markets' },
  { href: '/sim', id: 'sim', label: 'Simulator' },
  { href: '/new', id: 'pool', label: 'Launch a coin' },
] as const;

/** The site header on every page. The wallet control is the same everywhere. */
export function Nav({ active, onConnect }: { active: 'markets' | 'sim' | 'pool'; onConnect: () => void }) {
  return (
    <header className="hx-nav">
      <a className="hx-logo" href="/" aria-label="Hold or Break, home"><i aria-hidden="true" />Hold or Break</a>
      <nav className="hx-links" aria-label="Site">
        {LINKS.map(l => <a key={l.id} href={l.href} aria-current={active === l.id ? 'page' : undefined}>{l.label}</a>)}
      </nav>
      <span className="hx-grow" />
      <WalletButton onConnect={onConnect} />
    </header>
  );
}
