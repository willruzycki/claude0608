# ETF Overlap Analyzer

Analyst-facing tool for comparing 2–5 ETFs/funds: how much they overlap, how
concentrated the blend is, and — the hero metric — **how much unique exposure
each fund actually adds** versus the rest. That last one is the answer to the
question clients keep asking: *"does this fund still earn its place?"*

React + Vite + Tailwind, with a Vercel serverless function proxying Financial
Modeling Prep so the API key never touches the client.

## Quick start

```bash
npm install
npm run dev      # http://localhost:5173 — runs on bundled demo fixtures, no key needed
npm test         # overlap engine unit tests (hand-checked)
```

The app ships with illustrative offline holdings for SCHD, VTV, DGRO, SPYD, VYM,
and VOO, so it runs and demos with **no API key**. Type any of those tickers (or
use the suggestion chips).

## Live data (FMP)

1. Get a key at financialmodelingprep.com.
2. Local: `cp .env.example .env`, set `FMP_API_KEY`, then `vercel dev` (so the
   `/api` function runs). Plain `vite dev` has no serverless runtime and will
   fall back to fixtures.
3. Vercel: add `FMP_API_KEY` as a Project Environment Variable and deploy.

The proxy tries FMP's `stable/etf/holdings` then `v3/etf-holder`, normalizes the
fields, caches the parsed result for 30 min (rate-limit friendly), and falls
back to fixtures if FMP fails. Any ticker FMP covers will work — the bundled
fixtures are only a no-key convenience.

## The math (`src/lib/overlap.js`)

All pure functions, all unit-tested against a hand-checked example
(`overlap.test.js`):

- **Weighted overlap** — `Σ min(wᵢᴬ, wᵢᴮ)` over shared holdings. How much weight
  you literally double-own.
- **Jaccard** — shared names ÷ union of names. Breadth of overlap, ignoring
  weight.
- **Unique exposure added** — for each fund, `Σ max(0, wᵢ − wᵢ^rest)` where
  `rest` is the blend of all *other* funds at their slider weights. Equivalently
  `1 − overlap(fund, rest)`. This is *marginal*, not presence-based: a fund that
  piles more into a shared name still adds unique weight; a fund whose names are
  all already held at equal-or-higher weight reads ~0% and gets flagged.
- **Concentration** — single-name weights in the blend over a threshold.
- **Effective # holdings** — inverse-Herfindahl `1 / Σ pᵢ²` of the blend.

## Honesty rails

- **Coverage %** per fund (how much of NAV maps to an identifiable security).
  Holdings without a ticker fall back to name-matching; the unmatchable
  remainder (cash, derivatives) buckets to "Other" and is excluded from overlap.
- **As-of dates** shown per fund, with a stale warning — comparing a fund
  updated yesterday against one three weeks old manufactures phantom overlap
  differences. The demo fixtures deliberately use mismatched dates (SPYD is
  stale) so the warning is visible.

## Deploy

```bash
vercel            # zero-config: Vite static build + /api serverless functions
```
