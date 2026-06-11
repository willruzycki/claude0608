// Core overlap / redundancy engine.
//
// Everything here is a pure function over "funds". A fund is:
//   { ticker: 'SCHD', asOf: '2026-05-30', source: 'fmp'|'fixture',
//     holdings: [ { ticker, name, weight }, ... ] }
//
// `weight` is a FRACTION of the fund's NAV in [0, 1] (NOT a percentage).
// Weights for a fund need not sum to exactly 1 — top-holdings feeds and
// cash/derivative sleeves make real coverage < 100%, which we surface
// rather than paper over.

export const OTHER_KEY = '__OTHER__';

export function normalizeTicker(ticker) {
  const value = String(ticker || '').toUpperCase().trim();
  const compact = value.replace(/[$\s]/g, '').replace('-', '.').replace('/', '.');
  if (['BRK.B', 'BRKB', 'BRK.B.'].includes(compact)) return 'BRK.B';
  return value.replace('$', '') || '';
}

export function issuerKeyForHolding(holding = {}) {
  const ticker = normalizeTicker(holding.ticker || holding.holding_ticker);
  const name = normalizeName(holding.name || holding.holding_name);
  if (ticker === 'GOOG' || ticker === 'GOOGL' || name.includes('ALPHABET')) {
    return 'issuer:ALPHABET';
  }
  if (ticker === 'BRK.A' || ticker === 'BRK.B' || name.includes('BERKSHIRE HATHAWAY')) {
    return 'issuer:BERKSHIRE HATHAWAY';
  }
  return `issuer:${ticker || name}`;
}

// Strip corporate suffixes / punctuation so "Apple Inc." and "APPLE INC"
// collapse to the same key when a ticker is missing (bonds, some intl names).
export function normalizeName(name) {
  return (name || '')
    .toUpperCase()
    .replace(/[.,]/g, ' ')
    .replace(/\b(INC|INCORPORATED|CORP|CORPORATION|COMPANY|CO|LTD|LIMITED|PLC|SA|NV|AG|THE|CLASS\s+[A-C]|CL\s+[A-C]|COM|HLDGS?|HOLDINGS?)\b/g, ' ')
    .replace(/[^A-Z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Assign a stable join key to each holding and collapse duplicates
// (multiple lots / share classes) by summing their weights.
//   matchedBy: 'ticker' | 'name' | 'other'
export function keyHoldings(holdings = [], { matchMode = 'ticker' } = {}) {
  const byKey = new Map();
  for (const h of holdings) {
    const excluded = h.excluded || h.holding_type === 'non_equity_or_unmapped';
    const ticker = normalizeTicker(h.ticker || h.holding_ticker);
    const normName = normalizeName(h.name || h.holding_name);
    let key;
    let matchedBy;
    if (excluded) {
      key = OTHER_KEY;
      matchedBy = 'other';
    } else if (matchMode === 'issuer') {
      key = h.issuerKey || issuerKeyForHolding(h);
      matchedBy = 'issuer';
    } else if (h.cusip) {
      key = `cusip:${String(h.cusip).toUpperCase().trim()}`;
      matchedBy = 'cusip';
    } else if (h.isin) {
      key = `isin:${String(h.isin).toUpperCase().trim()}`;
      matchedBy = 'isin';
    } else if (ticker && ticker !== '-' && ticker !== 'N/A') {
      key = ticker;
      matchedBy = 'ticker';
    } else if (normName) {
      key = 'name:' + normName;
      matchedBy = 'name';
    } else {
      key = OTHER_KEY;
      matchedBy = 'other';
    }
    const weight = Number(h.weight) || 0;
    const existing = byKey.get(key);
    if (existing) {
      existing.weight += weight;
    } else {
      byKey.set(key, {
        key,
        ticker: ticker || null,
        name: h.name || h.holding_name || (matchedBy === 'other' ? 'Other / Unclassified' : ''),
        weight,
        matchedBy,
        cusip: h.cusip || null,
        isin: h.isin || null,
        issuerKey: h.issuerKey || issuerKeyForHolding(h),
      });
    }
  }
  return [...byKey.values()];
}

// Weight map of identifiable holdings only (key -> weight). Excludes OTHER.
function identifiedWeightMap(fund, options = {}) {
  const map = new Map();
  for (const h of keyHoldings(fund.holdings, options)) {
    if (h.matchedBy === 'other') continue;
    map.set(h.key, (map.get(h.key) || 0) + h.weight);
  }
  return map;
}

// Total identifiable weight (sum over non-OTHER holdings). This is the
// denominator we trust; the gap vs 1.0 is "coverage we don't have".
export function identifiedWeight(fund) {
  return identifiedWeightWithOptions(fund);
}

export function identifiedWeightWithOptions(fund, options = {}) {
  let total = 0;
  for (const w of identifiedWeightMap(fund, options).values()) total += w;
  return total;
}

// Coverage = identifiable weight present, clamped to [0,1]. Surfaced in the
// UI so two funds with different as-of dates / partial feeds aren't compared
// as if both were complete.
export function coverage(fund) {
  return Math.min(1, identifiedWeight(fund));
}

// Normalize an array of raw fund weights to fractions summing to 1.
// All-zero (or empty) input falls back to equal weight.
export function normalizeWeights(weights = []) {
  const nums = weights.map((w) => Math.max(0, Number(w) || 0));
  const sum = nums.reduce((a, b) => a + b, 0);
  if (sum <= 0) return nums.map(() => (nums.length ? 1 / nums.length : 0));
  return nums.map((w) => w / sum);
}

// Blend funds into one holdings list using portfolio weights.
// fundWeights are normalized internally. Returns rows sorted by combined
// weight desc, each carrying a per-fund contribution breakdown.
export function blend(funds, fundWeights) {
  return blendWithOptions(funds, fundWeights);
}

export function blendWithOptions(funds, fundWeights, options = {}) {
  const w = normalizeWeights(fundWeights);
  const byKey = new Map();
  funds.forEach((fund, i) => {
    const portW = w[i] || 0;
    for (const h of keyHoldings(fund.holdings, options)) {
      const contributed = portW * h.weight;
      if (contributed === 0) continue;
      const row = byKey.get(h.key) || {
        key: h.key,
        ticker: h.ticker,
        name: h.name,
        matchedBy: h.matchedBy,
        weight: 0,
        contributors: {},
      };
      row.weight += contributed;
      row.contributors[fund.ticker] = (row.contributors[fund.ticker] || 0) + contributed;
      if (!row.name && h.name) row.name = h.name;
      byKey.set(h.key, row);
    }
  });
  return [...byKey.values()].sort((a, b) => b.weight - a.weight);
}

// Weighted overlap between two funds: Σ min(w_i^A, w_i^B) over shared
// identifiable holdings. Result is a fraction in [0, 1]; bounded above by
// min(coverageA, coverageB).
export function weightedOverlap(fundA, fundB) {
  return weightedOverlapWithOptions(fundA, fundB);
}

export function weightedOverlapWithOptions(fundA, fundB, options = {}) {
  const a = identifiedWeightMap(fundA, options);
  const b = identifiedWeightMap(fundB, options);
  // iterate the smaller map
  const [small, large] = a.size <= b.size ? [a, b] : [b, a];
  let sum = 0;
  for (const [key, wa] of small) {
    const wb = large.get(key);
    if (wb != null) sum += Math.min(wa, wb);
  }
  return sum;
}

// Jaccard similarity on the holding NAME sets (unweighted):
// |A ∩ B| / |A ∪ B| over identifiable keys.
export function jaccard(fundA, fundB) {
  return jaccardWithOptions(fundA, fundB);
}

export function jaccardWithOptions(fundA, fundB, options = {}) {
  const a = new Set(identifiedWeightMap(fundA, options).keys());
  const b = new Set(identifiedWeightMap(fundB, options).keys());
  if (a.size === 0 && b.size === 0) return 0;
  let inter = 0;
  for (const k of a) if (b.has(k)) inter++;
  const union = a.size + b.size - inter;
  return union === 0 ? 0 : inter / union;
}

// THE HERO METRIC. For `target`, how much of its weight is NOT already
// covered by the OTHER funds (blended at their relative portfolio weights)?
//   unique_i = max(0, w_i^target - w_i^rest)
//   unique   = Σ unique_i
// Returns absolute unique weight, the target's identifiable total, and the
// fraction unique/total. With no other funds, everything is unique.
export function uniqueExposure(target, otherFunds, otherWeights) {
  return uniqueExposureWithOptions(target, otherFunds, otherWeights);
}

export function uniqueExposureWithOptions(target, otherFunds, otherWeights, options = {}) {
  const t = identifiedWeightMap(target, options);
  const total = [...t.values()].reduce((a, b) => a + b, 0);
  if (!otherFunds || otherFunds.length === 0) {
    return { unique: total, total, fraction: total > 0 ? 1 : 0 };
  }
  const rest = blendWithOptions(otherFunds, otherWeights, options);
  const restMap = new Map();
  for (const r of rest) {
    if (r.matchedBy === 'other') continue;
    restMap.set(r.key, (restMap.get(r.key) || 0) + r.weight);
  }
  let unique = 0;
  for (const [key, wt] of t) {
    const wr = restMap.get(key) || 0;
    unique += Math.max(0, wt - wr);
  }
  return { unique, total, fraction: total > 0 ? unique / total : 0 };
}

// Per-fund unique exposure across the whole selection: each fund vs. all the
// others, blended at their relative weights. `redundantThreshold` is a
// fraction (e.g. 0.15) — funds adding less unique exposure are flagged.
export function uniqueExposureForAll(funds, fundWeights, redundantThreshold = 0.15) {
  return uniqueExposureForAllWithOptions(funds, fundWeights, redundantThreshold);
}

export function uniqueExposureForAllWithOptions(funds, fundWeights, redundantThreshold = 0.15, options = {}) {
  const w = normalizeWeights(fundWeights);
  return funds.map((fund, i) => {
    const others = funds.filter((_, j) => j !== i);
    const otherWeights = w.filter((_, j) => j !== i);
    const ue = uniqueExposureWithOptions(fund, others, otherWeights, options);
    return {
      ticker: fund.ticker,
      ...ue,
      redundant: others.length > 0 && ue.fraction < redundantThreshold,
    };
  });
}

// Full pairwise matrices for weighted overlap and Jaccard.
export function overlapMatrix(funds) {
  return overlapMatrixWithOptions(funds);
}

export function overlapMatrixWithOptions(funds, options = {}) {
  const n = funds.length;
  const weighted = Array.from({ length: n }, () => new Array(n).fill(0));
  const jac = Array.from({ length: n }, () => new Array(n).fill(0));
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (i === j) {
        weighted[i][j] = identifiedWeightWithOptions(funds[i], options);
        jac[i][j] = 1;
      } else {
        weighted[i][j] = weightedOverlapWithOptions(funds[i], funds[j], options);
        jac[i][j] = jaccardWithOptions(funds[i], funds[j], options);
      }
    }
  }
  return { labels: funds.map((f) => f.ticker), weighted, jaccard: jac };
}

// Single-name concentration in a blended portfolio. `threshold` is a
// fraction (e.g. 0.05). Returns the (already sorted) rows plus any flagged.
export function concentration(blended, threshold = 0.05) {
  const flagged = blended.filter((r) => r.matchedBy !== 'other' && r.weight > threshold);
  const top = blended.find((r) => r.matchedBy !== 'other') || null;
  return { top, flagged, threshold };
}

// Effective number of unique holdings = inverse Herfindahl (inverse Simpson)
// of the blend's identifiable weights, renormalized to sum 1.
//   N_eff = 1 / Σ p_i^2
// Also returns the raw distinct-name count.
export function effectiveHoldings(blended) {
  const ws = blended.filter((r) => r.matchedBy !== 'other').map((r) => r.weight);
  const sum = ws.reduce((a, b) => a + b, 0);
  const count = ws.length;
  if (sum <= 0) return { effective: 0, count };
  let hhi = 0;
  for (const w of ws) {
    const p = w / sum;
    hhi += p * p;
  }
  return { effective: hhi > 0 ? 1 / hhi : 0, count };
}
