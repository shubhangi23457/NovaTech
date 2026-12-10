/** Rounds the top of a chart axis up to a "nice" number (1, 2, 2.5, 5 x 10^n). */
export function niceMax(value: number): number {
  if (!(value > 0)) return 1;
  const pow = 10 ** Math.floor(Math.log10(value));
  const n = value / pow;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
  return step * pow;
}

/** Compact rupee labels for axes: 1.2L, 45K ... (Indian numbering). */
export function compactInr(v: number): string {
  const n = Math.abs(v);
  if (n >= 10000000) return `₹${+(v / 10000000).toFixed(1)}Cr`;
  if (n >= 100000) return `₹${+(v / 100000).toFixed(1)}L`;
  if (n >= 1000) return `₹${+(v / 1000).toFixed(1)}K`;
  return `₹${Math.round(v)}`;
}
