import { useState } from 'react';
import { pct, fundColor, daysBetween } from '../lib/format.js';
import { TOP_INDEX_FUNDS } from '../lib/fundUniverse.js';
import { weightActionLabel } from '../lib/uiLabels.js';

const SUGGESTIONS = TOP_INDEX_FUNDS;
const PORTFOLIO_WEIGHT_MAX = 1000;

export default function Controls({
  funds,
  weights,
  onAdd,
  onRemove,
  onWeight,
  onEqualize,
  isEqualWeighted,
  redundantThreshold,
  setRedundantThreshold,
  concThreshold,
  setConcThreshold,
  dataMode,
  setDataMode,
  matchMode,
  setMatchMode,
  onRefresh,
  refreshing,
  loadingTicker,
  error,
  freshestAsOf,
}) {
  const [input, setInput] = useState('');
  const atMax = funds.length >= 5;
  const normSum = weights.reduce((a, b) => a + b, 0) || 1;

  function submit(e) {
    e.preventDefault();
    const t = input.toUpperCase().trim();
    if (t) onAdd(t);
    setInput('');
  }

  return (
    <div className="space-y-5">
      <div className="space-y-3">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Data mode
          </h2>
          <div className="mt-2 grid grid-cols-2 gap-1 rounded-md border border-slate-800 p-1 text-xs">
            <ModeButton active={dataMode === 'fast'} onClick={() => setDataMode('fast')}>
              Fast estimate
            </ModeButton>
            <ModeButton active={dataMode === 'full'} onClick={() => setDataMode('full')}>
              Full holdings
            </ModeButton>
          </div>
          <p className="mt-1 text-[10px] leading-snug text-slate-500">
            {dataMode === 'full'
              ? 'Tries official issuer holdings, then marks any top-25 fallback.'
              : 'Uses StockAnalysis top-25 estimate only.'}
          </p>
        </div>

        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Calculation mode
          </h2>
          <div className="mt-2 grid grid-cols-2 gap-1 rounded-md border border-slate-800 p-1 text-xs">
            <ModeButton active={matchMode === 'ticker'} onClick={() => setMatchMode('ticker')}>
              Ticker level
            </ModeButton>
            <ModeButton active={matchMode === 'issuer'} onClick={() => setMatchMode('issuer')}>
              Issuer level
            </ModeButton>
          </div>
        </div>
      </div>

      <div>
        <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          Funds <span className="text-slate-600">({funds.length}/5)</span>
        </h2>
        <form onSubmit={submit} className="mt-2 flex gap-2">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Add ticker e.g. SCHD"
            disabled={atMax}
            className="w-full rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-sm uppercase placeholder:normal-case placeholder:text-slate-600 focus:border-blue-500 focus:outline-none disabled:opacity-40"
          />
          <button
            type="submit"
            disabled={atMax || !input.trim()}
            className="shrink-0 rounded-md bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-500 disabled:opacity-40"
          >
            Add
          </button>
        </form>

        {!atMax && (
          <div className="mt-2 max-h-40 overflow-y-auto rounded-md border border-slate-800 bg-slate-950/40 p-1.5">
            <div className="flex flex-wrap gap-1.5">
            {SUGGESTIONS.filter((s) => !funds.some((f) => f.ticker === s.ticker)).map((s) => (
              <button
                key={s.ticker}
                onClick={() => onAdd(s.ticker)}
                title={s.name}
                className="rounded border border-slate-700 px-1.5 py-0.5 text-[11px] text-slate-400 hover:border-slate-500 hover:text-slate-200"
              >
                + {s.ticker}
              </button>
            ))}
            </div>
          </div>
        )}
        {error && <p className="mt-2 text-xs text-rose-400">{error}</p>}
        {loadingTicker && (
          <p className="mt-2 text-xs text-slate-500">Loading {loadingTicker}…</p>
        )}
      </div>

      {/* Per-fund portfolio weight sliders */}
      {funds.length > 0 && (
        <div>
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Portfolio weights
            </h2>
            <div className="flex items-center gap-3">
              <button
                onClick={onRefresh}
                disabled={refreshing}
                className="text-[11px] text-blue-400 hover:text-blue-300 disabled:opacity-40"
              >
                {refreshing ? 'Refreshing...' : 'Refresh holdings'}
              </button>
              <button
                onClick={onEqualize}
                className="text-[11px] text-blue-400 hover:text-blue-300"
              >
                {weightActionLabel(isEqualWeighted)}
              </button>
            </div>
          </div>
          <div className="mt-2 space-y-3">
            {funds.map((f, i) => {
              const normalized = weights[i] / normSum;
              const stale = daysBetween(f.asOf, freshestAsOf);
              return (
                <div key={f.ticker}>
                  <div className="flex items-baseline justify-between text-sm">
                    <span className="flex items-center gap-1.5 font-medium">
                      <span
                        className="inline-block h-2.5 w-2.5 rounded-full"
                        style={{ background: fundColor(i) }}
                      />
                      {f.ticker}
                      <button
                        onClick={() => onRemove(f.ticker)}
                        className="ml-1 text-slate-600 hover:text-rose-400"
                        title="Remove"
                      >
                        ✕
                      </button>
                    </span>
                    <span className="tabular-nums text-slate-300">
                      {pct(normalized, 0)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max={PORTFOLIO_WEIGHT_MAX}
                    value={weights[i]}
                    onChange={(e) => onWeight(i, Number(e.target.value))}
                    className="mt-1 w-full"
                  />
                  <div className="mt-0.5 flex justify-between text-[10px] text-slate-500">
                    <span>
                      cov {pct(f.coverage, 0)} · {sourceLabel(f)}
                    </span>
                    <span className={stale && stale > 14 ? 'text-amber-400' : ''}>
                      as of {f.asOf || '—'}
                      {stale && stale > 14 ? ` (${stale}d stale)` : ''}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Threshold sliders */}
      <div className="space-y-4 border-t border-slate-800 pt-4">
        <ThresholdSlider
          label="Redundancy flag"
          help="Flag funds adding less unique exposure than this"
          value={redundantThreshold}
          onChange={setRedundantThreshold}
          min={0}
          max={50}
        />
        <ThresholdSlider
          label="Concentration flag"
          help="Flag any single stock above this in the blend"
          value={concThreshold}
          onChange={setConcThreshold}
          min={1}
          max={20}
        />
      </div>
    </div>
  );
}

function ThresholdSlider({ label, help, value, onChange, min, max }) {
  return (
    <div>
      <div className="flex items-baseline justify-between text-sm">
        <span className="font-medium text-slate-300">{label}</span>
        <span className="tabular-nums text-slate-400">{pct(value / 100, 0)}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-1 w-full"
      />
      <p className="mt-0.5 text-[10px] text-slate-500">{help}</p>
    </div>
  );
}

function ModeButton({ active, onClick, children }) {
  return (
    <button
      onClick={onClick}
      className={`rounded px-2 py-1 ${
        active ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-200'
      }`}
    >
      {children}
    </button>
  );
}

function sourceLabel(fund) {
  if (fund.fallback) return 'Fallback: top-25 estimate';
  if (fund.dataMode === 'full_issuer_holdings') return 'Full issuer holdings';
  if (fund.dataMode === 'top25_estimate' || fund.source?.includes('stockanalysis')) {
    return 'Top-25 estimate only';
  }
  return fund.source || 'local';
}
