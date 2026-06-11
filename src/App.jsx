import { useEffect, useMemo, useState } from 'react';
import { getHoldingsWithOptions } from './lib/api.js';
import {
  blendWithOptions,
  overlapMatrixWithOptions,
  uniqueExposureForAllWithOptions,
  effectiveHoldings,
  concentration,
  normalizeWeights,
} from './lib/overlap.js';
import Controls from './components/Controls.jsx';
import SummaryCards from './components/SummaryCards.jsx';
import UniqueExposure from './components/UniqueExposure.jsx';
import OverlapMatrix from './components/OverlapMatrix.jsx';
import BlendTable from './components/BlendTable.jsx';
import UnmappedHoldings from './components/UnmappedHoldings.jsx';

const DEFAULTS = ['SCHD', 'VTV', 'DGRO'];

export default function App() {
  const [funds, setFunds] = useState([]);
  const [weights, setWeights] = useState([]); // raw slider values (0-100)
  const [redundantThreshold, setRedundantThreshold] = useState(15); // %
  const [concThreshold, setConcThreshold] = useState(5); // %
  const [dataMode, setDataMode] = useState('fast');
  const [matchMode, setMatchMode] = useState('ticker');
  const [loadingTicker, setLoadingTicker] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  async function loadTicker(ticker, mode = dataMode, refresh = false) {
    return getHoldingsWithOptions(ticker, { dataMode: mode, refresh });
  }

  async function addTicker(ticker) {
    setError('');
    if (funds.some((f) => f.ticker === ticker)) return;
    if (funds.length >= 5) return;
    setLoadingTicker(ticker);
    try {
      const data = await loadTicker(ticker);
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

  async function reloadFunds(nextMode = dataMode, refresh = false) {
    if (!funds.length) return;
    setRefreshing(true);
    setError('');
    try {
      const tickers = funds.map((f) => f.ticker);
      const nextFunds = [];
      for (const ticker of tickers) {
        // sequential keeps API load gentle and ordering stable
        // eslint-disable-next-line no-await-in-loop
        nextFunds.push(await loadTicker(ticker, nextMode, refresh));
      }
      setFunds(nextFunds);
    } catch (err) {
      setError(err.message || 'Could not refresh holdings');
    } finally {
      setRefreshing(false);
    }
  }

  function changeDataMode(nextMode) {
    setDataMode(nextMode);
    reloadFunds(nextMode, false);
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
  const isEqualWeighted = useMemo(() => {
    if (normWeights.length <= 1) return true;
    const target = 1 / normWeights.length;
    return normWeights.every((w) => Math.abs(w - target) < 0.005);
  }, [normWeights]);

  const matchOptions = useMemo(() => ({ matchMode }), [matchMode]);
  const blended = useMemo(
    () => blendWithOptions(funds, weights, matchOptions),
    [funds, weights, matchOptions]
  );
  const matrix = useMemo(
    () => overlapMatrixWithOptions(funds, matchOptions),
    [funds, matchOptions]
  );
  const uniqueRows = useMemo(
    () => uniqueExposureForAllWithOptions(funds, weights, redundantThreshold / 100, matchOptions),
    [funds, weights, redundantThreshold, matchOptions]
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
  const dataSourceLabel = useMemo(() => {
    if (!funds.length) return dataMode === 'full' ? 'Full Holdings Mode' : 'Fast Estimate Mode';
    if (funds.some((f) => f.fallback)) return 'mixed: full + top-25 fallback';
    if (dataMode === 'fast') return 'Top-25 estimate only';
    if (funds.every((f) => f.dataMode === 'full_issuer_holdings')) {
      return 'Full issuer holdings';
    }
    return 'mixed local/live';
  }, [dataMode, funds]);

  const unmappedHoldings = useMemo(
    () =>
      funds.flatMap((fund) =>
        (fund.unmappedHoldings || []).map((h) => ({
          ...h,
          fundTicker: fund.ticker,
        }))
      ),
    [funds]
  );

  const modeWarning =
    dataMode === 'fast' || funds.some((f) => f.fallback)
      ? 'This is a top-25 estimate and may understate overlap/concentration.'
      : 'Full holdings from issuer source.';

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
            data: {dataSourceLabel}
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
            isEqualWeighted={isEqualWeighted}
            redundantThreshold={redundantThreshold}
            setRedundantThreshold={setRedundantThreshold}
            concThreshold={concThreshold}
            setConcThreshold={setConcThreshold}
            dataMode={dataMode}
            setDataMode={changeDataMode}
            matchMode={matchMode}
            setMatchMode={setMatchMode}
            onRefresh={() => reloadFunds(dataMode, true)}
            refreshing={refreshing}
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
              <div
                className={`rounded-lg border px-4 py-3 text-sm ${
                  dataMode === 'fast' || funds.some((f) => f.fallback)
                    ? 'border-amber-500/30 bg-amber-500/5 text-amber-200'
                    : 'border-emerald-500/30 bg-emerald-500/5 text-emerald-200'
                }`}
              >
                {modeWarning}
              </div>
              <SummaryCards
                effective={eff}
                topHolding={conc.top}
                mostRedundant={mostRedundant}
                concThreshold={concThreshold / 100}
                flaggedCount={conc.flagged.length}
                matchMode={matchMode}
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
                matchMode={matchMode}
              />
              <UnmappedHoldings rows={unmappedHoldings} />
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
