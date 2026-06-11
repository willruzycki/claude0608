import { useMemo, useState } from 'react';
import { pct, fundColor } from '../lib/format.js';

// Blended holdings table: every name in the combined portfolio, with a stacked
// contributor bar showing which funds supply it. Sortable, concentration-aware.
export default function BlendTable({ blended, funds, fundIndex, concThreshold, matchMode }) {
  const [sort, setSort] = useState({ key: 'weight', dir: 'desc' });
  const [showAll, setShowAll] = useState(false);

  const rows = useMemo(() => {
    const r = [...blended];
    const { key, dir } = sort;
    r.sort((a, b) => {
      let av;
      let bv;
      if (key === 'name') {
        av = (a.ticker || a.name || '').toString();
        bv = (b.ticker || b.name || '').toString();
        return dir === 'asc' ? av.localeCompare(bv) : bv.localeCompare(av);
      }
      av = a.weight;
      bv = b.weight;
      return dir === 'asc' ? av - bv : bv - av;
    });
    return r;
  }, [blended, sort]);

  const visible = showAll ? rows : rows.slice(0, 25);

  function header(key, label, align = 'left') {
    const active = sort.key === key;
    return (
      <th
        className={`cursor-pointer select-none p-2 font-medium text-slate-400 hover:text-slate-200 text-${align}`}
        onClick={() =>
          setSort((s) => ({
            key,
            dir: s.key === key && s.dir === 'desc' ? 'asc' : 'desc',
          }))
        }
      >
        {label}
        {active && <span className="ml-1 text-[10px]">{sort.dir === 'desc' ? '▼' : '▲'}</span>}
      </th>
    );
  }

  return (
    <section className="rounded-lg border border-slate-800 bg-slate-900/40 p-4">
      <div className="flex items-baseline justify-between">
        <h2 className="text-sm font-semibold">Blended portfolio</h2>
        <span className="text-xs text-slate-500">
          {rows.length} {matchMode === 'issuer' ? 'issuers' : 'positions'}
        </span>
      </div>

      <div className="mt-3 overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-slate-800">
              {header('name', 'Holding')}
              <th className="p-2 text-left font-medium text-slate-400">Sources</th>
              {header('weight', 'Weight', 'right')}
            </tr>
          </thead>
          <tbody>
            {visible.map((r) => {
              const isOther = r.matchedBy === 'other';
              const flagged = !isOther && r.weight > concThreshold;
              return (
                <tr key={r.key} className="border-b border-slate-800/50">
                  <td className="p-2">
                    <span className="font-medium">
                      {r.ticker || <span className="text-slate-500">{r.name}</span>}
                    </span>
                    {r.ticker && (
                      <span className="ml-2 text-xs text-slate-500">{r.name}</span>
                    )}
                    {flagged && (
                      <span className="ml-2 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                        concentrated
                      </span>
                    )}
                  </td>
                  <td className="p-2">
                    <div className="flex h-2 w-28 overflow-hidden rounded-full bg-slate-800">
                      {funds.map((f) => {
                        const c = r.contributors[f.ticker] || 0;
                        if (!c) return null;
                        return (
                          <div
                            key={f.ticker}
                            title={`${f.ticker}: ${pct(c)}`}
                            style={{
                              width: `${(c / r.weight) * 100}%`,
                              background: fundColor(fundIndex[f.ticker] ?? 0),
                            }}
                          />
                        );
                      })}
                    </div>
                  </td>
                  <td className="p-2 text-right tabular-nums">
                    <span className={flagged ? 'text-amber-300' : ''}>{pct(r.weight, 2)}</span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {rows.length > 25 && (
        <button
          onClick={() => setShowAll((s) => !s)}
          className="mt-3 text-xs text-blue-400 hover:text-blue-300"
        >
          {showAll ? 'Show top 25' : `Show all ${rows.length}`}
        </button>
      )}
    </section>
  );
}
