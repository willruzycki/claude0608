// Client-side holdings fetch with a per-session in-memory cache.
//
// In production it hits the /api/holdings serverless proxy (key stays server
// side). During `vite dev` there is no serverless runtime, so a failed proxy
// call transparently falls back to the bundled fixtures — the app stays fully
// usable locally without `vercel dev` or any key.

import { getFixture } from './fixtures.js';

const cache = new Map(); // ticker -> Promise<payload>

function coverageOf(holdings) {
  const sum = holdings
    .filter((h) => h.ticker)
    .reduce((s, h) => s + (h.weight || 0), 0);
  return Math.min(1, sum);
}

function fixturePayload(ticker) {
  const fx = getFixture(ticker);
  if (!fx) return null;
  return {
    ticker: fx.ticker,
    name: fx.name,
    asOf: fx.asOf,
    source: 'fixture',
    coverage: coverageOf(fx.holdings),
    holdings: fx.holdings,
  };
}

async function fetchHoldings(ticker) {
  try {
    const res = await fetch(`/api/holdings?ticker=${encodeURIComponent(ticker)}`);
    if (res.ok) return await res.json();
    // 404 from the proxy and no local fixture -> surface the proxy error.
    if (res.status === 404 && !getFixture(ticker)) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error || `No holdings for ${ticker}`);
    }
  } catch {
    // network error / no serverless runtime in `vite dev`
  }
  const fx = fixturePayload(ticker);
  if (fx) return fx;
  throw new Error(
    `No holdings for "${ticker}". Set FMP_API_KEY for live data, or try a bundled ticker.`
  );
}

export function getHoldings(ticker) {
  const key = String(ticker || '').toUpperCase().trim();
  if (!key) return Promise.reject(new Error('Empty ticker'));
  if (!cache.has(key)) {
    const p = fetchHoldings(key).catch((err) => {
      cache.delete(key); // don't cache failures
      throw err;
    });
    cache.set(key, p);
  }
  return cache.get(key);
}

export function clearCache() {
  cache.clear();
}
