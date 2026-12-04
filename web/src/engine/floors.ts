/* The smallest public numbers worth showing (design-process 6g: a small number says "nobody is here").
   Below its floor a number gives its space to the next real thing ("Be first to bet"), never a sentence about it.
   PLACEHOLDERS: set by eye against the local fork's week (4 Dec 2026: pots $560–$6,670, LPs paid $2,220–$4,971). */
export const FLOOR = {
  /** the hero's quiet line: bet today, paid to LPs */ heroUSD: 1000,
  /** a card's "in today's pot" */ potUSD: 100,
  /** "LPs earned" on a finished week */ lpsUSD: 100,
} as const;

export const shown = (k: keyof typeof FLOOR, v: number | null | undefined) => v != null && Number.isFinite(v) && v >= FLOOR[k];
