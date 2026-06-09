// Small presentation helpers shared across components.

export const pct = (x, dp = 1) =>
  x == null || Number.isNaN(x) ? '—' : `${(x * 100).toFixed(dp)}%`;

export const num = (x, dp = 1) =>
  x == null || Number.isNaN(x) ? '—' : x.toFixed(dp);

// Heatmap background for a value in [0, max]. Low = transparent, high = blue.
export function heat(value, max) {
  if (!max || max <= 0) return 'transparent';
  const t = Math.max(0, Math.min(1, value / max));
  // alpha ramps with intensity; hue stays in the blue band.
  return `rgba(91, 157, 255, ${(t * 0.85).toFixed(3)})`;
}

// Distinct, stable-ish color per fund ticker for chips / contributor bars.
const PALETTE = ['#5b9dff', '#34d399', '#f59e0b', '#f472b6', '#a78bfa'];
export function fundColor(index) {
  return PALETTE[index % PALETTE.length];
}

// How stale is a holdings as-of date relative to the freshest in the set?
// Returns days, or null if unknown.
export function daysBetween(a, b) {
  if (!a || !b) return null;
  const da = new Date(a).getTime();
  const db = new Date(b).getTime();
  if (Number.isNaN(da) || Number.isNaN(db)) return null;
  return Math.round(Math.abs(da - db) / 86400000);
}
