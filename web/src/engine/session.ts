'use client';
/* The visitor's account, shared by every component (the header, the pages, the connect sheet). */
import { useSyncExternalStore } from 'react';
import { knownAccount } from './chain';
import { clearWallet, onAccountChange } from './wallets';

let account: string | null = null;
let booted = false;
const subs = new Set<() => void>();

export function setAccount(a: string | null) {
  if (a === account) return;
  account = a;
  subs.forEach(f => f());
}
export const getAccount = () => account;
export function useAccount(): string | null {
  return useSyncExternalStore(
    f => { subs.add(f); return () => { subs.delete(f); }; },
    () => account,
    () => null,
  );
}
/** Once per page: reuse the wallet the visitor connected before, without a prompt. */
export async function bootAccount() {
  if (booted) return;
  booted = true;
  onAccountChange(setAccount);
  setAccount(await knownAccount());
}
export function forgetWallet() {
  clearWallet();
  setAccount(null);
}
