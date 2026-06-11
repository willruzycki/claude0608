import { describe, it, expect } from 'vitest';
import {
  keyHoldings,
  normalizeName,
  normalizeWeights,
  identifiedWeight,
  coverage,
  blend,
  weightedOverlap,
  jaccard,
  uniqueExposure,
  uniqueExposureForAll,
  weightedOverlapWithOptions,
  blendWithOptions,
  effectiveHoldings,
  concentration,
} from './overlap.js';

// ---------------------------------------------------------------------------
// Hand-checked fixtures. All weights are fractions of NAV.
//
//   A: AAPL .5, MSFT .3, KO  .2          (sum 1.0)
//   B: AAPL .4, MSFT .1, XOM .5          (sum 1.0)
//   C: AAPL .6, GOOG .4                  (sum 1.0)
// ---------------------------------------------------------------------------
const A = {
  ticker: 'A',
  holdings: [
    { ticker: 'AAPL', name: 'Apple Inc', weight: 0.5 },
    { ticker: 'MSFT', name: 'Microsoft Corp', weight: 0.3 },
    { ticker: 'KO', name: 'Coca-Cola Co', weight: 0.2 },
  ],
};
const B = {
  ticker: 'B',
  holdings: [
    { ticker: 'AAPL', name: 'Apple Inc', weight: 0.4 },
    { ticker: 'MSFT', name: 'Microsoft Corp', weight: 0.1 },
    { ticker: 'XOM', name: 'Exxon Mobil', weight: 0.5 },
  ],
};
const C = {
  ticker: 'C',
  holdings: [
    { ticker: 'AAPL', name: 'Apple Inc', weight: 0.6 },
    { ticker: 'GOOG', name: 'Alphabet Inc', weight: 0.4 },
  ],
};

const approx = (x, y, eps = 1e-9) => expect(Math.abs(x - y)).toBeLessThan(eps);

describe('normalizeName', () => {
  it('collapses corporate suffixes and punctuation', () => {
    expect(normalizeName('Apple Inc.')).toBe('APPLE');
    expect(normalizeName('JPMORGAN CHASE & CO')).toBe('JPMORGAN CHASE');
    expect(normalizeName('Alphabet Inc. Class A')).toBe('ALPHABET');
  });
});

describe('keyHoldings', () => {
  it('keys by ticker, falls back to name, buckets the rest as Other', () => {
    const rows = keyHoldings([
      { ticker: 'AAPL', name: 'Apple Inc', weight: 0.5 },
      { ticker: '', name: 'US DOLLAR CASH', weight: 0.1 },
      { ticker: null, name: '', weight: 0.05 },
    ]);
    expect(rows.find((r) => r.key === 'AAPL').matchedBy).toBe('ticker');
    expect(rows.find((r) => r.matchedBy === 'name').name).toBe('US DOLLAR CASH');
    expect(rows.find((r) => r.matchedBy === 'other')).toBeTruthy();
  });

  it('merges duplicate keys by summing weight', () => {
    const rows = keyHoldings([
      { ticker: 'AAPL', name: 'Apple', weight: 0.3 },
      { ticker: 'AAPL', name: 'Apple', weight: 0.2 },
    ]);
    expect(rows).toHaveLength(1);
    approx(rows[0].weight, 0.5);
  });
});

describe('normalizeWeights', () => {
  it('normalizes to sum 1', () => {
    const w = normalizeWeights([1, 1, 2]);
    approx(w.reduce((a, b) => a + b, 0), 1);
    approx(w[2], 0.5);
  });
  it('falls back to equal weight when all zero', () => {
    expect(normalizeWeights([0, 0])).toEqual([0.5, 0.5]);
  });
});

describe('identifiedWeight / coverage', () => {
  it('sums identifiable weight and excludes Other', () => {
    approx(identifiedWeight(A), 1.0);
    const withCash = {
      ticker: 'X',
      holdings: [
        { ticker: 'AAPL', name: 'Apple', weight: 0.6 },
        { ticker: '', name: '', weight: 0.4 }, // Other
      ],
    };
    approx(identifiedWeight(withCash), 0.6);
    approx(coverage(withCash), 0.6);
  });
});

describe('weightedOverlap', () => {
  it('A vs B = Σ min over shared = 0.5', () => {
    // min(.5,.4)=.4 (AAPL) + min(.3,.1)=.1 (MSFT) = .5
    approx(weightedOverlap(A, B), 0.5);
  });
  it('is symmetric', () => {
    approx(weightedOverlap(A, B), weightedOverlap(B, A));
  });
  it('self-overlap equals identified weight', () => {
    approx(weightedOverlap(A, A), 1.0);
  });
});

describe('issuer-level matching', () => {
  it('keeps GOOG and GOOGL separate at ticker level but combines them at issuer level', () => {
    const goog = {
      ticker: 'GOOG_FUND',
      holdings: [{ ticker: 'GOOG', name: 'Alphabet Inc Class C', weight: 0.4 }],
    };
    const googl = {
      ticker: 'GOOGL_FUND',
      holdings: [{ ticker: 'GOOGL', name: 'Alphabet Inc Class A', weight: 0.3 }],
    };
    approx(weightedOverlap(goog, googl), 0);
    approx(weightedOverlapWithOptions(goog, googl, { matchMode: 'issuer' }), 0.3);
  });
});

describe('jaccard', () => {
  it('A vs B = 2 shared / 4 union = 0.5', () => {
    approx(jaccard(A, B), 0.5);
  });
  it('A vs C = 1 shared / 4 union = 0.25', () => {
    // A={AAPL,MSFT,KO} C={AAPL,GOOG}; shared AAPL=1, union=4
    approx(jaccard(A, C), 0.25);
  });
});

describe('uniqueExposure (the hero metric)', () => {
  it('A vs [B] = 0.5 unique', () => {
    // AAPL max(0,.5-.4)=.1, MSFT max(0,.3-.1)=.2, KO max(0,.2-0)=.2 => .5
    const ue = uniqueExposure(A, [B], [1]);
    approx(ue.unique, 0.5);
    approx(ue.fraction, 0.5);
  });

  it('B vs [A] = 0.5 unique (XOM carries it)', () => {
    const ue = uniqueExposure(B, [A], [1]);
    approx(ue.unique, 0.5);
  });

  it('unique == total - weightedOverlap for the two-fund case', () => {
    const ue = uniqueExposure(A, [B], [1]);
    approx(ue.unique, identifiedWeight(A) - weightedOverlap(A, B));
  });

  it('A vs [B,C] blended 50/50 = 0.45 unique', () => {
    // rest: AAPL .5, MSFT .05, XOM .25, GOOG .2
    // A unique: AAPL max(0,.5-.5)=0, MSFT max(0,.3-.05)=.25, KO max(0,.2-0)=.2 => .45
    const ue = uniqueExposure(A, [B, C], [0.5, 0.5]);
    approx(ue.unique, 0.45);
    approx(ue.fraction, 0.45);
  });

  it('with no other funds, everything is unique', () => {
    const ue = uniqueExposure(A, [], []);
    approx(ue.fraction, 1);
  });
});

describe('uniqueExposureForAll', () => {
  it('flags funds below the redundancy threshold', () => {
    // D holds only AAPL & MSFT, each at LOWER weight than the blend of A,B
    // already provides (rest: AAPL .45, MSFT .2). So D adds no marginal
    // exposure -> unique fraction 0 -> redundant. (A fund that piled MORE
    // into AAPL would NOT be redundant; this metric is marginal, not presence.)
    const D = {
      ticker: 'D',
      holdings: [
        { ticker: 'AAPL', name: 'Apple', weight: 0.2 },
        { ticker: 'MSFT', name: 'Microsoft', weight: 0.1 },
      ],
    };
    const res = uniqueExposureForAll([A, B, D], [1, 1, 1], 0.15);
    const d = res.find((r) => r.ticker === 'D');
    approx(d.fraction, 0);
    expect(d.redundant).toBe(true);

    // A standalone fund (no others) is never flagged redundant.
    const solo = uniqueExposureForAll([A], [1], 0.15)[0];
    expect(solo.redundant).toBe(false);
    approx(solo.fraction, 1);
  });
});

describe('blend', () => {
  it('A,B equal weight collapses by ticker with contributor breakdown', () => {
    const out = blend([A, B], [1, 1]);
    const aapl = out.find((r) => r.key === 'AAPL');
    // .5*.5 + .5*.4 = .45
    approx(aapl.weight, 0.45);
    approx(aapl.contributors.A, 0.25);
    approx(aapl.contributors.B, 0.2);
    // sorted desc
    expect(out[0].weight).toBeGreaterThanOrEqual(out[1].weight);
  });

  it('blended weights sum to 1 for full funds', () => {
    const out = blend([A, B], [1, 1]);
    approx(out.reduce((a, b) => a + b.weight, 0), 1);
  });

  it('blended_weight = portfolio_weight x holding_weight summed across funds', () => {
    const out = blendWithOptions([A, B], [3, 1], { matchMode: 'ticker' });
    const aapl = out.find((r) => r.key === 'AAPL');
    // A is 75% portfolio weight, B is 25%: .75*.5 + .25*.4 = .475
    approx(aapl.weight, 0.475);
  });
});

describe('effectiveHoldings', () => {
  it('A,B equal weight => N_eff = 1/0.315 ≈ 3.1746, 4 names', () => {
    // blend: AAPL .45, MSFT .2, KO .1, XOM .25; Σp² = .315
    const out = blend([A, B], [1, 1]);
    const eff = effectiveHoldings(out);
    approx(eff.effective, 1 / 0.315, 1e-6);
    expect(eff.count).toBe(4);
  });
});

describe('Other bucket does not create phantom overlap (regression)', () => {
  // A fund listing only its top names plus an unnamed remainder. The remainder
  // must bucket to Other and be excluded from overlap — otherwise two funds'
  // remainders (sharing no real identity) would manufacture huge fake overlap.
  const P = {
    ticker: 'P',
    holdings: [
      { ticker: 'AAPL', name: 'Apple', weight: 0.1 },
      { ticker: null, name: null, weight: 0.9 }, // Other
    ],
  };
  const Q = {
    ticker: 'Q',
    holdings: [
      { ticker: 'AAPL', name: 'Apple', weight: 0.1 },
      { ticker: null, name: null, weight: 0.9 }, // Other
    ],
  };

  it('buckets ticker-less, name-less rows as Other', () => {
    const rows = keyHoldings(P.holdings);
    expect(rows.find((r) => r.matchedBy === 'other').weight).toBeCloseTo(0.9, 9);
  });

  it('overlap counts only the real shared holding, not the Other buckets', () => {
    // Only AAPL .1 is shared; the two 0.9 Other chunks must NOT overlap.
    approx(weightedOverlap(P, Q), 0.1);
  });

  it('identified weight / coverage excludes Other', () => {
    approx(identifiedWeight(P), 0.1);
    approx(coverage(P), 0.1);
  });

  it('effective holdings ignores the Other bucket', () => {
    const out = blend([P, Q], [1, 1]); // AAPL .1, Other .9
    const eff = effectiveHoldings(out);
    expect(eff.count).toBe(1); // only AAPL counts as a distinct name
  });
});

describe('concentration', () => {
  it('flags single names above threshold', () => {
    const out = blend([A, B], [1, 1]); // AAPL .45 is the top
    const c = concentration(out, 0.3);
    expect(c.top.key).toBe('AAPL');
    expect(c.flagged.map((r) => r.key)).toContain('AAPL');
    expect(c.flagged.map((r) => r.key)).not.toContain('KO'); // .1 < .3
  });
});
