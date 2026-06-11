import { useState } from 'react';
import { pct } from '../lib/format.js';

export default function UnmappedHoldings({ rows }) {
  const [open, setOpen] = useState(false);
  if (!rows?.length) return null;

  const visible = open ? rows : rows.slice(0, 8);

  return (
    <section className="rounded-lg border border-slate-800 bg-slate-900/40 p-4">
      <div className="flex items-baseline justify-between">
        <h2 className="text-sm font-semibold">Unmapped / excluded holdings</h2>
        <span className="text-xs text-slate-500">{rows.length} rows</span>
      </div>
      <p className="mt-1 text-xs text-slate-500">
        Cash, collateral, derivatives, options, futures, swaps, and unmapped rows are
        excluded from overlap math.
      </p>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-slate-800">
              <th className="p-2 text-left font-medium text-slate-400">Fund</th>
              <th className="p-2 text-left font-medium text-slate-400">Holding</th>
              <th className="p-2 text-left font-medium text-slate-400">Reason</th>
              <th className="p-2 text-right font-medium text-slate-400">Weight</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((row, i) => (
              <tr key={`${row.fundTicker}-${row.holding_name}-${i}`} className="border-b border-slate-800/50">
                <td className="p-2 font-medium">{row.fundTicker}</td>
                <td className="p-2 text-slate-300">
                  {row.holding_ticker || row.ticker || '—'}
                  <span className="ml-2 text-xs text-slate-500">
                    {row.holding_name || row.name || 'Unclassified'}
                  </span>
                </td>
                <td className="p-2 text-xs text-slate-500">
                  {row.holding_type || 'unmapped'}
                </td>
                <td className="p-2 text-right tabular-nums">{pct(row.weight || 0, 2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > 8 && (
        <button
          onClick={() => setOpen((v) => !v)}
          className="mt-3 text-xs text-blue-400 hover:text-blue-300"
        >
          {open ? 'Show fewer' : `Show all ${rows.length}`}
        </button>
      )}
    </section>
  );
}
