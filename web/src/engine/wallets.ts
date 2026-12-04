/* Wallet discovery (EIP-6963). Each installed wallet announces itself with its name, icon and a provider, so the
   page lists the wallets this browser really has, with no account, no project ID and no extra dependency. Browsers
   without any announcing wallet fall back to window.ethereum (one legacy provider). */

export type Eip1193 = { request(a: { method: string; params?: unknown[] }): Promise<any> };
export type Wallet = { uuid: string; name: string; icon: string; rdns: string; provider: Eip1193 };

const KEY = 'hob-wallet';
const found = new Map<string, Wallet>();
let listening = false;
let picked: Eip1193 | null = null;
let pickedName = '';

function listen() {
  if (listening || typeof window === 'undefined') return;
  listening = true;
  window.addEventListener('eip6963:announceProvider', (e: Event) => {
    const d = (e as CustomEvent<{ info: { uuid: string; name: string; icon: string; rdns: string }; provider: Eip1193 }>).detail;
    if (d?.info?.rdns && d.provider) found.set(d.info.rdns, { ...d.info, provider: d.provider });
  });
  window.dispatchEvent(new Event('eip6963:requestProvider'));
}

/** Wallets in this browser right now. Call again after a moment: some wallets announce late. */
export function listWallets(): Wallet[] {
  listen();
  const list = [...found.values()];
  const eth = (globalThis as { ethereum?: Eip1193 }).ethereum;
  if (!list.length && eth) list.push({ uuid: 'legacy', name: 'Browser wallet', icon: '', rdns: 'legacy', provider: eth });
  return list;
}

/** Wait briefly for wallets to announce, then return them. */
export async function discoverWallets(ms = 350): Promise<Wallet[]> {
  listen();
  await new Promise(r => setTimeout(r, ms));
  return listWallets();
}

/** The wallet the visitor picked. Falls back to window.ethereum so a page reload before a pick still works. */
export function activeProvider(): Eip1193 | undefined {
  return picked ?? (globalThis as { ethereum?: Eip1193 }).ethereum;
}

type AccountListener = (a: string | null) => void;
const accountListeners = new Set<AccountListener>();
const watched = new WeakSet<Eip1193>();
/** Called when the wallet's account changes (the visitor switches accounts, or locks the wallet). */
export function onAccountChange(f: AccountListener) { accountListeners.add(f); return () => { accountListeners.delete(f); }; }
function watch(p: Eip1193) {
  const on = (p as { on?: (e: string, f: (a: string[]) => void) => void }).on;
  if (!on || watched.has(p)) return;
  watched.add(p);
  on.call(p, 'accountsChanged', (a: string[]) => accountListeners.forEach(f => f(a?.[0] ?? null)));
}

export function choose(w: Wallet) {
  picked = w.provider; pickedName = w.name; watch(w.provider);
  try { localStorage.setItem(KEY, w.rdns); } catch { /* private mode: the pick lasts this page only */ }
}

/** The wallet the visitor used last (its rdns), so the sheet can pre-select it. */
export function lastWalletRdns(): string { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } }

/** Forget the pick: the site stops using that wallet until the visitor connects again. */
export function clearWallet() { picked = null; pickedName = ''; try { localStorage.removeItem(KEY); } catch { /* ignore */ } }

/** After a reload: the wallet the visitor picked last time, if it is still installed. */
export async function restoreWallet(): Promise<Eip1193 | null> {
  const rdns = lastWalletRdns();
  if (!rdns) return null;
  const w = (await discoverWallets(250)).find(x => x.rdns === rdns);
  if (!w) return null;
  picked = w.provider; pickedName = w.name; watch(w.provider);
  return w.provider;
}

/** The picked wallet's name for the page ("MetaMask"), or a neutral word before a pick. */
export const walletName = () => pickedName || 'Wallet';

export const INSTALL = [
  { name: 'MetaMask', href: 'https://metamask.io/download/' },
  { name: 'Rabby', href: 'https://rabby.io/' },
];
