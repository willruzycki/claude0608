// Vercel serverless function: GET /api/holdings?ticker=SCHD
//
// Proxies Financial Modeling Prep so FMP_API_KEY never reaches the client.
// Returns a canonical shape the engine understands:
//   { ticker, name, asOf, source, coverage, holdings: [{ ticker, name, weight }] }
// weight is a FRACTION of NAV. Falls back to bundled fixtures when no key is
// configured or FMP fails, so the app always returns something usable.

import { getFixture } from '../src/lib/fixtures.js';

// Module-scope cache survives across warm invocations. We cache the NORMALIZED
// payload (cheap to serve, already parsed) with a short TTL to stay under
// FMP's free-tier rate limits.
const CACHE = new Map(); // ticker -> { at, payload }
const TTL_MS = 1000 * 60 * 30; // 30 min

const FMP = 'https://financialmodelingprep.com';

// FMP feeds vary in field names across endpoints/versions. Map defensively.
function normalizeRows(rows) {
  if (!Array.isArray(rows)) return [];
  return rows
    .map((r) => {
      const ticker = r.asset || r.symbol || r.ticker || null;
      const name = r.name || r.securityName || r.holdingName || '';
      // weightPercentage is a percent (e.g. 4.5); some feeds use `weight`
      // already as a fraction. Detect by magnitude.
      let raw = r.weightPercentage ?? r.weight ?? r.weightPct ?? null;
      let weight;
      if (raw == null) {
        weight = 0;
      } else {
        raw = Number(raw) || 0;
        weight = raw > 1.0000001 ? raw / 100 : raw;
      }
      return { ticker: ticker || null, name, weight };
    })
    .filter((h) => h.weight > 0 || h.ticker || h.name);
}

function coverageOf(holdings) {
  const sum = holdings
    .filter((h) => h.ticker)
    .reduce((s, h) => s + (h.weight || 0), 0);
  return Math.min(1, sum);
}

async function fetchFmp(ticker, key) {
  // Try the stable holdings endpoint first, then the classic etf-holder.
  const attempts = [
    `${FMP}/stable/etf/holdings?symbol=${encodeURIComponent(ticker)}&apikey=${key}`,
    `${FMP}/api/v3/etf-holder/${encodeURIComponent(ticker)}?apikey=${key}`,
  ];
  for (const url of attempts) {
    try {
      const res = await fetch(url);
      if (!res.ok) continue;
      const json = await res.json();
      const rows = Array.isArray(json) ? json : json?.holdings || [];
      const holdings = normalizeRows(rows);
      if (holdings.length > 0) {
        const asOf =
          rows[0]?.updated || rows[0]?.date || rows[0]?.lastUpdated || null;
        return { holdings, asOf };
      }
    } catch {
      // try next endpoint
    }
  }
  return null;
}

export default async function handler(req, res) {
  const ticker = String(req.query?.ticker || '').toUpperCase().trim();
  if (!ticker) {
    res.status(400).json({ error: 'Missing ?ticker=' });
    return;
  }

  const cached = CACHE.get(ticker);
  if (cached && Date.now() - cached.at < TTL_MS) {
    res.setHeader('x-cache', 'hit');
    res.status(200).json(cached.payload);
    return;
  }

  const key = process.env.FMP_API_KEY;
  let payload = null;

  if (key) {
    const live = await fetchFmp(ticker, key);
    if (live) {
      payload = {
        ticker,
        name: ticker,
        asOf: live.asOf,
        source: 'fmp',
        coverage: coverageOf(live.holdings),
        holdings: live.holdings,
      };
    }
  }

  if (!payload) {
    const fx = getFixture(ticker);
    if (fx) {
      payload = {
        ticker: fx.ticker,
        name: fx.name,
        asOf: fx.asOf,
        source: key ? 'fixture-fallback' : 'fixture',
        coverage: coverageOf(fx.holdings),
        holdings: fx.holdings,
      };
    }
  }

  if (!payload) {
    res.status(404).json({
      error: `No holdings for "${ticker}". Set FMP_API_KEY for live data, or try one of the bundled tickers.`,
    });
    return;
  }

  CACHE.set(ticker, { at: Date.now(), payload });
  res.setHeader('x-cache', 'miss');
  res.status(200).json(payload);
}
