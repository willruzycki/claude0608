# ETF Overlap Analyzer — Summary

Repo: https://github.com/willruzycki/claude0608

## What it is

A web app for comparing 2–5 ETFs: how much they overlap, how concentrated the
blend is, and — the hero metric — **how much unique exposure each fund actually
adds** versus the rest ("does this fund still earn its place?").

Stack: React 18 + Vite + Tailwind, Python static server for local use
(`serve_dist.py`), Vercel serverless proxy (`api/holdings.js`) for deployment.

## What's done

### Core engine (`src/lib/overlap.js`) — unit-tested
- **Weighted overlap**: Σ min(wᵢᴬ, wᵢᴮ) over shared holdings
- **Jaccard similarity**: shared names ÷ union
- **Unique exposure added**: marginal weight beyond what the other funds
  already provide; funds under a threshold (default 15%) get flagged redundant
- **Concentration**: single-name flags above a threshold (default 5%)
- **Effective holdings**: inverse Herfindahl of the blend
- **Other-bucket handling**: cash/derivatives/unmapped rows excluded from
  overlap (with a regression test — an earlier bug let unnamed remainder rows
  create ~90% phantom overlap)

### Data layer
- **Two data modes**:
  - *Fast Estimate* — StockAnalysis top-25 holdings, clearly labeled
    "Top-25 estimate only"
  - *Full Holdings* — issuer adapter structure (SPDR, Invesco, Vanguard,
    iShares, Schwab, First Trust); falls back to top-25 with an explicit
    "Fallback: top-25 estimate" label, never silently mixed
- **Two calculation modes**: ticker-level (GOOG ≠ GOOGL) and issuer-level
  (GOOG + GOOGL → Alphabet, BRK.A/B → Berkshire)
- Matching priority: CUSIP → ISIN → normalized ticker → normalized name
- Holdings cache (`.fmp-cache/`) keyed by ticker+mode+source+date, with a
  "Refresh holdings" button
- Bundled demo fixtures (SCHD, VTV, DGRO, SPYD, VYM, VOO) so the app runs
  with no API key
- FMP proxy written and ready (set `FMP_API_KEY`); not yet tested live

### UI
- Fund weight sliders (0–1000 range, auto-normalized) with live recompute
- Pairwise overlap heatmap (Weighted overlap / Jaccard toggle)
- Unique-exposure hero panel with plain-English redundancy callout
- Blended portfolio table with per-fund contributor bars
- Unmapped-holdings table, coverage % and as-of date per fund (stale warning)
- Correct labels: "Weighted overlap" (not "Weighted Jaccard"); custom weights
  don't show "Equal weight"; mode warnings shown per data source

### Run it
```bash
cd etf-overlap
python3 serve_dist.py        # serves the built app + local /api/holdings
# open http://localhost:5173
```

## What still needs to be done

1. **Free up disk space** — the machine is at 96% capacity. This was the root
   cause of vite/esbuild build hangs, test hangs, and the original failed git
   push. Until cleared, use `serve_dist.py` + direct esbuild bundling instead
   of `npm run build`.
2. **Real issuer importers** — the adapter structure exists, but most issuer
   sites need XLSX parsing or session handling; today most funds fall back to
   top-25. Implementing 2–3 real importers (SPDR and iShares publish clean
   CSVs) would make Full Holdings Mode genuinely full.
3. **More funds** — expand the fixture set (VIG, DVY, JEPI, QQQ, IVV, RSP,
   sector SPDRs...) and/or wire a live FMP key so any ticker works.
4. **Live FMP test** — proxy code is ready; needs an API key and a one-fund
   sanity check of the returned weights.
5. **Vercel deploy** — push-button: connect the repo, set `FMP_API_KEY`,
   deploy. `vercel.json` is already in place.
6. **Test runner stability** — vitest hangs on this machine (disk +
   vite/esbuild IPC). Engine tests pass when run; CI on GitHub Actions would
   give a clean environment.
7. **Polish** — export blend to CSV, shareable URL state, metric help
   tooltips, mobile layout, accessibility pass.
