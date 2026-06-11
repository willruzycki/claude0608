import { useState } from 'react';
import { pct, heat } from '../lib/format.js';
import { WEIGHTED_OVERLAP_LABEL } from '../lib/uiLabels.js';

// Pairwise overlap heatmap. Toggle between weighted overlap (Σ min) and
// Jaccard (shared names / union).
export default function OverlapMatrix({ matrix }) {
  const [mode, setMode] = useState('weighted');
  if (!matrix || matrix.labels.length < 2) return null;

  const { labels } = matrix;
  const data = mode === 'weighted' ? matrix.weighted : matrix.jaccard;

  // Scale heat by the largest off-diagonal value so contrast is meaningful.
  let max = 0;
  for (let i = 0; i < labels.length; i++)
    for (let j = 0; j < labels.length; j++)
      if (i !== j) max = Math.max(max, data[i][j]);

  return (
    <section className="rounded-lg border border-slate-800 bg-slate-900/40 p-4">
      <div className="flex items-baseline justify-between">
        <h2 className="text-sm font-semibold">Pairwise overlap</h2>
        <div className="flex gap-1 rounded-md border border-slate-700 p-0.5 text-xs">
          <Toggle on={mode === 'weighted'} onClick={() => setMode('weighted')}>
            {WEIGHTED_OVERLAP_LABEL}
          </Toggle>
          <Toggle on={mode === 'jaccard'} onClick={() => setMode('jaccard')}>
            Jaccard
          </Toggle>
        </div>
      </div>
      <p className="mt-1 text-xs text-slate-500">
        {mode === 'weighted'
          ? 'Σ min(weightₐ, weight_b) over shared holdings — how much weight you actually double-own.'
          : 'Shared names ÷ union of names — breadth of overlap, ignoring weight.'}
      </p>

      <div className="mt-3 overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr>
              <th className="p-1.5"></th>
              {labels.map((l) => (
                <th key={l} className="p-1.5 text-center font-medium text-slate-400">
                  {l}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {labels.map((rowLabel, i) => (
              <tr key={rowLabel}>
                <td className="p-1.5 font-medium text-slate-400">{rowLabel}</td>
                {labels.map((colLabel, j) => (
                  <td
                    key={colLabel}
                    className="p-1.5 text-center tabular-nums"
                    style={{
                      background: i === j ? 'rgba(148,163,184,0.08)' : heat(data[i][j], max),
                      color: i === j ? '#64748b' : '#e6e9ef',
                    }}
                  >
                    {i === j ? '—' : pct(data[i][j])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Toggle({ on, onClick, children }) {
  return (
    <button
      onClick={onClick}
      className={`rounded px-2 py-0.5 ${
        on ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-200'
      }`}
    >
      {children}
    </button>
  );
}
