/** Alle beløp i appen er heltall i øre. */

const nok = new Intl.NumberFormat("nb-NO", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

/** 12345 -> "123,45 kr", 10000 -> "100 kr" */
export function formatKr(cents: number): string {
  const kr = cents / 100;
  const s = Number.isInteger(kr)
    ? nok.format(kr)
    : new Intl.NumberFormat("nb-NO", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(kr);
  return `${s} kr`;
}

/** "123,45" / "123.45" / "1 234" -> 12345. Ugyldig -> null */
export function parseKr(input: string): number | null {
  const clean = input.replace(/\s|kr/gi, "").replace(",", ".");
  if (!/^\d+(\.\d{0,2})?$/.test(clean)) return null;
  const cents = Math.round(parseFloat(clean) * 100);
  return Number.isFinite(cents) ? cents : null;
}

/** For redigering: 12345 -> "123,45", 10000 -> "100" */
export function centsToInput(cents: number): string {
  return cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2).replace(".", ",");
}

/**
 * Fordeler et beløp etter vekter med "største rest"-metoden, slik at
 * summen alltid blir nøyaktig lik totalen (ingen øre forsvinner).
 */
export function allocate(totalCents: number, weights: number[]): number[] {
  const sumW = weights.reduce((a, b) => a + b, 0);
  if (sumW <= 0) return weights.map(() => 0);
  const raw = weights.map((w) => (totalCents * w) / sumW);
  const floors = raw.map(Math.floor);
  let rest = totalCents - floors.reduce((a, b) => a + b, 0);
  const order = raw
    .map((r, i) => ({ i, frac: r - Math.floor(r) }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (const { i } of order) {
    if (rest <= 0) break;
    if (weights[i] > 0) {
      floors[i] += 1;
      rest -= 1;
    }
  }
  return floors;
}
