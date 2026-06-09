import { pct, fundColor } from '../lib/format.js';

// THE HERO PANEL. Per-fund unique exposure vs. the rest of the selection,
// with a plain-English redundancy callout — this is the question clients
// actually ask ("does fund X still earn its place?").
export default function UniqueExposure({ rows, threshold, fundIndex }) {
  if (!rows || rows.length === 0) return null;

  const sorted = [...rows].sort((a, b) => a.fraction - b.fraction);
  const worst = sorted[0];
  const single = rows.length < 2;

  return (
    <section className="rounded-lg border border-slate-800 bg-slate-900/40 p-4">
      <div className="flex items-baseline justify-between">
        <h2 className="text-sm font-semibold">Unique exposure added</h2>
        <span className="text-xs text-slate-500">
          % of each fund not already covered by the others
        </span>
      </div>

      {/* Callout */}
      {!single && (
        <p
          className={`mt-3 rounded-md px-3 py-2 text-sm ${
            worst.redundant
              ? 'bg-rose-500/10 text-rose-200'
              : 'bg-slate-800/60 text-slate-300'
          }`}
        >
          {worst.redundant ? (
            <>
              <strong>{worst.ticker}</strong> adds only{' '}
              <strong>{pct(worst.fraction)}</strong> unique exposure versus the
              rest — likely redundant below your {pct(threshold, 0)} threshold.
            </>
          ) : (
            <>
              Every fund clears the {pct(threshold, 0)} bar. Least differentiated
              is <strong>{worst.ticker}</strong> at{' '}
              <strong>{pct(worst.fraction)}</strong> unique.
            </>
          )}
        </p>
      )}

      <div className="mt-3 space-y-2.5">
        {rows.map((r) => {
          const i = fundIndex[r.ticker] ?? 0;
          return (
            <div key={r.ticker}>
              <div className="flex items-baseline justify-between text-sm">
                <span className="font-medium">
                  {r.ticker}
                  {r.redundant && (
                    <span className="ml-2 rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-rose-300">
                      redundant
                    </span>
                  )}
                </span>
                <span className="tabular-nums text-slate-300">{pct(r.fraction)}</span>
              </div>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${Math.min(100, r.fraction * 100)}%`,
                    background: r.redundant ? '#f43f5e' : fundColor(i),
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
