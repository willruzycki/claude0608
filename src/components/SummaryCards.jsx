import { pct, num } from '../lib/format.js';

function Card({ label, value, sub, tone = 'default' }) {
  const toneCls =
    tone === 'warn'
      ? 'border-amber-500/40 bg-amber-500/5'
      : tone === 'bad'
        ? 'border-rose-500/40 bg-rose-500/5'
        : 'border-slate-800 bg-slate-900/40';
  return (
    <div className={`rounded-lg border ${toneCls} p-3`}>
      <div className="text-[11px] uppercase tracking-wider text-slate-500">{label}</div>
      <div className="mt-1 text-2xl font-semibold tabular-nums">{value}</div>
      {sub && <div className="mt-0.5 text-xs text-slate-400">{sub}</div>}
    </div>
  );
}

export default function SummaryCards({ effective, topHolding, mostRedundant, concThreshold, flaggedCount, matchMode }) {
  const levelLabel = matchMode === 'issuer' ? 'issuer' : 'ticker';
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Card
        label="Effective holdings"
        value={num(effective.effective, 1)}
        sub={`${effective.count} distinct ${levelLabel}s`}
      />
      <Card
        label="Largest position"
        value={topHolding ? pct(topHolding.weight) : '—'}
        sub={topHolding ? topHolding.ticker || topHolding.name : '—'}
        tone={topHolding && topHolding.weight > concThreshold ? 'warn' : 'default'}
      />
      <Card
        label="Names over threshold"
        value={flaggedCount}
        sub={`> ${pct(concThreshold, 0)} ${levelLabel}-level`}
        tone={flaggedCount > 0 ? 'warn' : 'default'}
      />
      <Card
        label="Most redundant fund"
        value={mostRedundant ? mostRedundant.ticker : '—'}
        sub={mostRedundant ? `${pct(mostRedundant.fraction)} unique` : '—'}
        tone={mostRedundant && mostRedundant.redundant ? 'bad' : 'default'}
      />
    </div>
  );
}
