import { useEffect, useMemo, useState } from 'react';
import { getHoldings } from './lib/api.js';
import {
  blend,
  overlapMatrix,
  uniqueExposureForAll,
  effectiveHoldings,
  concentration,
  normalizeWeights,
} from './lib/overlap.js';
import Controls from './components/Controls.jsx';
import SummaryCards from './components/SummaryCards.jsx';
import UniqueExposure from './components/UniqueExposure.jsx';
import OverlapMatrix from './components/OverlapMatrix.jsx';
import BlendTable from './components/BlendTable.jsx';

const DEFAULTS = ['SCHD', 'VTV', 'DGRO'];

export default function App() {
  const [funds, setFunds] = useState([]);
  const [weights, setWeights] = useState([]); // raw slider values (0-100)
  const [redundantThreshold, setRedundantThreshold] = useState(15); // %
  const [concThreshold, setConcThreshold] = useState(5); // %
  const [loadingTicker, setLoadingTicker] = useState(null);
  const [error, setError] = useState('');

  async function addTicker(ticker) {
    setError('');
    if (funds.some((f) => f.ticker === ticker)) return;
    if (funds.length >= 5) return;
    setLoadingTicker(ticker);
    try {
      const data = await getHoldings(ticker);
      setFunds((prev) =>
        prev.some((f) => f.ticker === data.ticker) ? prev : [...prev, data]
      );
      setWeights((prev) => [...prev, 50]);
    } catch (err) {
      setError(err.message || `Could not load ${ticker}`);
    } finally {
      setLoadingTicker(null);
    }
  }

  function removeTicker(ticker) {
    setFunds((prev) => {
      const idx = prev.findIndex((f) => f.ticker === ticker);
      if (idx === -1) return prev;
      setWeights((w) => w.filter((_, i) => i !== idx));
      return prev.filter((f) => f.ticker !== ticker);
    });
  }

  function setWeight(i, val) {
    setWeights((prev) => prev.map((w, j) => (j === i ? val : w)));
  }

  function equalize() {
    setWeights((prev) => prev.map(() => 50));
  }

  // Load a sensible default trio once on mount.
  useEffect(() => {
    (async () => {
      for (const t of DEFAULTS) {
        // sequential so weights array stays aligned
        // eslint-disable-next-line no-await-in-loop
        await addTicker(t);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fundIndex = useMemo(
    () => Object.fromEntries(funds.map((f, i) => [f.ticker, i])),
    [funds]
  );

  const freshestAsOf = useMemo(() => {
    const dates = funds.map((f) => f.asOf).filter(Boolean).sort();
    return dates.length ? dates[dates.length - 1] : null;
  }, [funds]);

  const normWeights = useMemo(() => normalizeWeights(weights), [weights]);

  const blended = useMemo(() => blend(funds, weights), [funds, weights]);
  const matrix = useMemo(() => overlapMatrix(funds), [funds]);
  const uniqueRows = useMemo(
    () => uniqueExposureForAll(funds, weights, redundantThreshold / 100),
    [funds, weights, redundantThreshold]
  );
  const eff = useMemo(() => effectiveHoldings(blended), [blended]);
  const conc = useMemo(
    () => concentration(blended, concThreshold / 100),
    [blended, concThreshold]
  );

  const mostRedundant = useMemo(() => {
    if (uniqueRows.length < 2) return null;
    return [...uniqueRows].sort((a, b) => a.fraction - b.fraction)[0];
  }, [uniqueRows]);

  const hasFunds = funds.length > 0;

  return (
    <div className="min-h-full">
      <header className="border-b border-slate-800 px-5 py-3">
        <div className="mx-auto flex max-w-7xl items-baseline justify-between">
          <h1 className="text-base font-semibold">
            ETF Overlap Analyzer
            <span className="ml-2 text-xs font-normal text-slate-500">
              redundancy &amp; concentration, live
            </span>
          </h1>
          <a
            href="https://site.financialmodelingprep.com/developer/docs"
            target="_blank"
            rel="noreferrer"
            className="text-xs text-slate-500 hover:text-slate-300"
          >
            data: FMP {funds[0]?.source?.startsWith('fixture') ? '(demo fixtures)' : ''}
          </a>
        </div>
      </header>

      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-5 px-5 py-5 lg:grid-cols-[300px_1fr]">
        {/* Left: controls */}
        <aside className="lg:sticky lg:top-5 lg:self-start">
          <Controls
            funds={funds}
            weights={weights}
            onAdd={addTicker}
            onRemove={removeTicker}
            onWeight={setWeight}
            onEqualize={equalize}
            redundantThreshold={redundantThreshold}
            setRedundantThreshold={setRedundantThreshold}
            concThreshold={concThreshold}
            setConcThreshold={setConcThreshold}
            loadingTicker={loadingTicker}
            error={error}
            freshestAsOf={freshestAsOf}
          />
        </aside>

        {/* Right: results */}
        <main className="space-y-5">
          {!hasFunds ? (
            <div className="rounded-lg border border-dashed border-slate-800 p-12 text-center text-slate-500">
              Add 2–5 funds to compare their overlap.
            </div>
          ) : (
            <>
              <SummaryCards
                effective={eff}
                topHolding={conc.top}
                mostRedundant={mostRedundant}
                concThreshold={concThreshold / 100}
                flaggedCount={conc.flagged.length}
              />
              <UniqueExposure
                rows={uniqueRows}
                threshold={redundantThreshold / 100}
                fundIndex={fundIndex}
              />
              <OverlapMatrix matrix={matrix} />
              <BlendTable
                blended={blended}
                funds={funds}
                fundIndex={fundIndex}
                concThreshold={concThreshold / 100}
              />
              <p className="text-[11px] leading-relaxed text-slate-600">
                Weighted overlap = Σ min(weightₐ, weight_b) over shared holdings.
                Unique exposure = share of a fund's weight beyond what the others
                already provide (1 − overlap vs. the blended rest). Coverage shows
                how much of each fund maps to an identifiable security — compare
                with as-of dates in mind, since mismatched filing dates create
                phantom overlap differences.
              </p>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
