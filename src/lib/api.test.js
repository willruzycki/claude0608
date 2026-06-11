import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearCache, getHoldingsWithOptions } from './api.js';

afterEach(() => {
  clearCache();
  vi.unstubAllGlobals();
});

describe('getHoldingsWithOptions', () => {
  it('returns a clearly marked top-25 fallback when full holdings are unavailable', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => ({
          ticker: 'SPY',
          source: 'stockanalysis-top25',
          dataMode: 'top25_estimate',
          modeLabel: 'Fallback: top-25 estimate',
          fallback: true,
          holdings: [{ ticker: 'AAPL', name: 'Apple Inc', weight: 0.07 }],
        }),
      }))
    );

    const data = await getHoldingsWithOptions('SPY', { dataMode: 'full' });
    expect(data.fallback).toBe(true);
    expect(data.modeLabel).toBe('Fallback: top-25 estimate');
    expect(fetch).toHaveBeenCalledWith('/api/holdings?ticker=SPY&mode=full');
  });
});
