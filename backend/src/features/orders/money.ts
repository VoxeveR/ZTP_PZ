/** Prices are NUMERIC strings like "149.90"; arithmetic is done in integer cents to avoid rounding errors. */
export function toCents(amount: string): number {
  return Math.round(Number(amount) * 100);
}

export function formatCents(cents: number): string {
  return (cents / 100).toFixed(2);
}
