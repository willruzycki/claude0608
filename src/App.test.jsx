// @vitest-environment jsdom
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, screen, cleanup, waitFor, within } from '@testing-library/react';
import App from './App.jsx';
import { clearCache } from './lib/api.js';

// Force the fixture path: stub fetch to reject instantly so getHoldings() falls
// back to bundled fixtures with no real socket (which otherwise leaves an open
// handle that stalls vitest from exiting).
beforeEach(() => {
  clearCache();
  vi.stubGlobal('fetch', () => Promise.reject(new Error('no network in test')));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

// Mounts the real App. getHoldings() will try /api/holdings (no server in the
// test env -> rejects) and fall back to the bundled fixtures, exactly like
// `vite dev`. This proves the full UI wiring renders without crashing or
// looping, independent of the preview panel.
describe('App (smoke)', () => {
  it('renders header and the empty state immediately', () => {
    render(<App />);
    expect(screen.getByText('ETF Overlap Analyzer')).toBeTruthy();
  });

  it('loads the default trio from fixtures and renders all result panels', async () => {
    render(<App />);

    // Default funds load (SCHD, VTV, DGRO) -> their sliders/labels appear.
    await waitFor(
      () => {
        expect(screen.getAllByText('SCHD').length).toBeGreaterThan(0);
        expect(screen.getAllByText('VTV').length).toBeGreaterThan(0);
        expect(screen.getAllByText('DGRO').length).toBeGreaterThan(0);
      },
      { timeout: 4000 }
    );

    // Hero metric + every results panel rendered.
    expect(screen.getByText('Unique exposure added')).toBeTruthy();
    expect(screen.getByText('Pairwise overlap')).toBeTruthy();
    expect(screen.getByText('Blended portfolio')).toBeTruthy();
    expect(screen.getByText('Effective holdings')).toBeTruthy();

    // 3 fund sliders + 2 threshold sliders.
    const sliders = document.querySelectorAll('input[type=range]');
    expect(sliders.length).toBe(5);

    // Blend table actually has rows with a real holding (AVGO is in all three).
    const tables = document.querySelectorAll('table');
    expect(tables.length).toBeGreaterThanOrEqual(2); // overlap matrix + blend table
    expect(screen.getAllByText('AVGO').length).toBeGreaterThan(0);

    // A concrete overlap number is shown (percent string somewhere in a cell).
    const blendSection = screen.getByText('Blended portfolio').closest('section');
    expect(within(blendSection).getAllByText(/%/).length).toBeGreaterThan(0);
  });
});
