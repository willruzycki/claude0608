// Client-side holdings fetch with a per-session in-memory cache.
//
// In production it hits the /api/holdings serverless proxy (key stays server
// side). During `vite dev` there is no serverless runtime, so a failed proxy
// call transparently falls back to the bundled fixtures — the app stays fully
// usable locally without `vercel dev` or any key.

import { getFixture } from './fixtures.js';

const cache = new Map(); // ticker|mode -> Promise<payload>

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
  return fetchHoldingsWithOptions(ticker, {});
}

async function fetchHoldingsWithOptions(ticker, { dataMode = 'fast', refresh = false } = {}) {
  try {
    const params = new URLSearchParams({
      ticker,
      mode: dataMode === 'full' ? 'full' : 'fast',
    });
    if (refresh) params.set('refresh', '1');
    const res = await fetch(`/api/holdings?${params.toString()}`);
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
  return getHoldingsWithOptions(ticker, {});
}

export function getHoldingsWithOptions(ticker, options = {}) {
  const key = String(ticker || '').toUpperCase().trim();
  if (!key) return Promise.reject(new Error('Empty ticker'));
  const dataMode = options.dataMode === 'full' ? 'full' : 'fast';
  const cacheKey = `${key}|${dataMode}`;
  if (options.refresh) cache.delete(cacheKey);
  if (!cache.has(cacheKey)) {
    const p = fetchHoldingsWithOptions(key, options).catch((err) => {
      cache.delete(cacheKey); // don't cache failures
      throw err;
    });
    cache.set(cacheKey, p);
  }
  return cache.get(cacheKey);
}

export function clearCache() {
  cache.clear();
}
