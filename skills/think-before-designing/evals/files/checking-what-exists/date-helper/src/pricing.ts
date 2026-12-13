export function withTax(cents: number, rate = 0.2): number {
  return Math.round(cents * (1 + rate));
}

export function applyDiscount(cents: number, pct: number): number {
  if (pct < 0 || pct > 100) throw new RangeError("discount must be 0 to 100");
  return Math.round(cents * (1 - pct / 100));
}
