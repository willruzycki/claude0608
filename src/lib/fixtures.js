// Illustrative offline holdings so the app runs and demos with NO API key.
// Weights are FRACTIONS of NAV. Each fund lists its top names plus a remainder
// row with NO ticker and NO name, so it buckets to "Other" (excluded from
// overlap/concentration) and coverage % realistically reflects top-holdings-
// only. The as-of dates differ on purpose — SPYD is deliberately stale to
// exercise the date/coverage warnings.
//
// IMPORTANT: the remainder must have no name. If it carried a label like
// "Remaining holdings", every fund's remainder would share that name, the
// engine would treat it as one security held by all funds, and it would
// manufacture huge phantom overlap. A real OTHER bucket avoids that.
//
// These numbers are approximate and for demonstration only. With FMP_API_KEY
// set, the /api/holdings proxy returns real holdings and these are unused.

function fund(ticker, name, asOf, holdings) {
  const identified = holdings.reduce((s, h) => s + h.weight, 0);
  const other = Math.max(0, 1 - identified);
  return {
    ticker,
    name,
    asOf,
    source: 'fixture',
    holdings: [
      ...holdings,
      // No ticker, no name -> bucketed as Other by keyHoldings.
      { ticker: null, name: null, weight: other },
    ],
  };
}

export const FIXTURES = {
  SCHD: fund('SCHD', 'Schwab U.S. Dividend Equity ETF', '2026-05-30', [
    { ticker: 'AVGO', name: 'Broadcom Inc', weight: 0.046 },
    { ticker: 'KO', name: 'Coca-Cola Co', weight: 0.043 },
    { ticker: 'VZ', name: 'Verizon Communications Inc', weight: 0.04 },
    { ticker: 'PEP', name: 'PepsiCo Inc', weight: 0.04 },
    { ticker: 'ABBV', name: 'AbbVie Inc', weight: 0.039 },
    { ticker: 'CSCO', name: 'Cisco Systems Inc', weight: 0.038 },
    { ticker: 'HD', name: 'Home Depot Inc', weight: 0.038 },
    { ticker: 'AMGN', name: 'Amgen Inc', weight: 0.037 },
    { ticker: 'CVX', name: 'Chevron Corp', weight: 0.037 },
    { ticker: 'MRK', name: 'Merck & Co Inc', weight: 0.036 },
    { ticker: 'TXN', name: 'Texas Instruments Inc', weight: 0.035 },
    { ticker: 'PM', name: 'Philip Morris International Inc', weight: 0.034 },
    { ticker: 'LMT', name: 'Lockheed Martin Corp', weight: 0.033 },
    { ticker: 'BMY', name: 'Bristol-Myers Squibb Co', weight: 0.032 },
    { ticker: 'PFE', name: 'Pfizer Inc', weight: 0.031 },
  ]),

  VTV: fund('VTV', 'Vanguard Value ETF', '2026-05-31', [
    { ticker: 'BRK.B', name: 'Berkshire Hathaway Inc Class B', weight: 0.035 },
    { ticker: 'JPM', name: 'JPMorgan Chase & Co', weight: 0.032 },
    { ticker: 'XOM', name: 'Exxon Mobil Corp', weight: 0.028 },
    { ticker: 'AVGO', name: 'Broadcom Inc', weight: 0.026 },
    { ticker: 'JNJ', name: 'Johnson & Johnson', weight: 0.024 },
    { ticker: 'PG', name: 'Procter & Gamble Co', weight: 0.023 },
    { ticker: 'WMT', name: 'Walmart Inc', weight: 0.022 },
    { ticker: 'UNH', name: 'UnitedHealth Group Inc', weight: 0.021 },
    { ticker: 'HD', name: 'Home Depot Inc', weight: 0.02 },
    { ticker: 'ABBV', name: 'AbbVie Inc', weight: 0.019 },
    { ticker: 'MRK', name: 'Merck & Co Inc', weight: 0.018 },
    { ticker: 'BAC', name: 'Bank of America Corp', weight: 0.017 },
    { ticker: 'KO', name: 'Coca-Cola Co', weight: 0.016 },
    { ticker: 'CVX', name: 'Chevron Corp', weight: 0.016 },
    { ticker: 'CSCO', name: 'Cisco Systems Inc', weight: 0.015 },
    { ticker: 'WFC', name: 'Wells Fargo & Co', weight: 0.014 },
  ]),

  DGRO: fund('DGRO', 'iShares Core Dividend Growth ETF', '2026-05-15', [
    { ticker: 'AAPL', name: 'Apple Inc', weight: 0.038 },
    { ticker: 'MSFT', name: 'Microsoft Corp', weight: 0.035 },
    { ticker: 'JPM', name: 'JPMorgan Chase & Co', weight: 0.032 },
    { ticker: 'XOM', name: 'Exxon Mobil Corp', weight: 0.028 },
    { ticker: 'JNJ', name: 'Johnson & Johnson', weight: 0.026 },
    { ticker: 'ABBV', name: 'AbbVie Inc', weight: 0.024 },
    { ticker: 'HD', name: 'Home Depot Inc', weight: 0.022 },
    { ticker: 'AVGO', name: 'Broadcom Inc', weight: 0.021 },
    { ticker: 'PG', name: 'Procter & Gamble Co', weight: 0.02 },
    { ticker: 'KO', name: 'Coca-Cola Co', weight: 0.019 },
    { ticker: 'CVX', name: 'Chevron Corp', weight: 0.018 },
    { ticker: 'MRK', name: 'Merck & Co Inc', weight: 0.017 },
    { ticker: 'PEP', name: 'PepsiCo Inc', weight: 0.016 },
    { ticker: 'CSCO', name: 'Cisco Systems Inc', weight: 0.015 },
    { ticker: 'WMT', name: 'Walmart Inc', weight: 0.014 },
  ]),

  SPYD: fund('SPYD', 'SPDR Portfolio S&P 500 High Dividend ETF', '2026-04-30', [
    { ticker: 'KMI', name: 'Kinder Morgan Inc', weight: 0.015 },
    { ticker: 'WMB', name: 'Williams Cos Inc', weight: 0.015 },
    { ticker: 'OKE', name: 'ONEOK Inc', weight: 0.014 },
    { ticker: 'T', name: 'AT&T Inc', weight: 0.014 },
    { ticker: 'VZ', name: 'Verizon Communications Inc', weight: 0.014 },
    { ticker: 'MO', name: 'Altria Group Inc', weight: 0.013 },
    { ticker: 'PFE', name: 'Pfizer Inc', weight: 0.013 },
    { ticker: 'KEY', name: 'KeyCorp', weight: 0.013 },
    { ticker: 'IRM', name: 'Iron Mountain Inc', weight: 0.012 },
    { ticker: 'O', name: 'Realty Income Corp', weight: 0.012 },
    { ticker: 'DOW', name: 'Dow Inc', weight: 0.012 },
    { ticker: 'FANG', name: 'Diamondback Energy Inc', weight: 0.012 },
    { ticker: 'CVX', name: 'Chevron Corp', weight: 0.012 },
    { ticker: 'ABBV', name: 'AbbVie Inc', weight: 0.011 },
    { ticker: 'BMY', name: 'Bristol-Myers Squibb Co', weight: 0.011 },
  ]),

  VYM: fund('VYM', 'Vanguard High Dividend Yield ETF', '2026-05-29', [
    { ticker: 'BRK.B', name: 'Berkshire Hathaway Inc Class B', weight: 0.033 },
    { ticker: 'JPM', name: 'JPMorgan Chase & Co', weight: 0.031 },
    { ticker: 'AVGO', name: 'Broadcom Inc', weight: 0.028 },
    { ticker: 'XOM', name: 'Exxon Mobil Corp', weight: 0.026 },
    { ticker: 'JNJ', name: 'Johnson & Johnson', weight: 0.024 },
    { ticker: 'PG', name: 'Procter & Gamble Co', weight: 0.023 },
    { ticker: 'HD', name: 'Home Depot Inc', weight: 0.021 },
    { ticker: 'ABBV', name: 'AbbVie Inc', weight: 0.02 },
    { ticker: 'WMT', name: 'Walmart Inc', weight: 0.019 },
    { ticker: 'MRK', name: 'Merck & Co Inc', weight: 0.018 },
    { ticker: 'KO', name: 'Coca-Cola Co', weight: 0.017 },
    { ticker: 'BAC', name: 'Bank of America Corp', weight: 0.016 },
    { ticker: 'CVX', name: 'Chevron Corp', weight: 0.016 },
    { ticker: 'PEP', name: 'PepsiCo Inc', weight: 0.015 },
    { ticker: 'CSCO', name: 'Cisco Systems Inc', weight: 0.014 },
  ]),

  VOO: fund('VOO', 'Vanguard S&P 500 ETF', '2026-05-30', [
    { ticker: 'AAPL', name: 'Apple Inc', weight: 0.071 },
    { ticker: 'MSFT', name: 'Microsoft Corp', weight: 0.065 },
    { ticker: 'NVDA', name: 'NVIDIA Corp', weight: 0.06 },
    { ticker: 'AMZN', name: 'Amazon.com Inc', weight: 0.038 },
    { ticker: 'META', name: 'Meta Platforms Inc', weight: 0.024 },
    { ticker: 'GOOGL', name: 'Alphabet Inc Class A', weight: 0.022 },
    { ticker: 'GOOG', name: 'Alphabet Inc Class C', weight: 0.019 },
    { ticker: 'AVGO', name: 'Broadcom Inc', weight: 0.018 },
    { ticker: 'BRK.B', name: 'Berkshire Hathaway Inc Class B', weight: 0.017 },
    { ticker: 'TSLA', name: 'Tesla Inc', weight: 0.015 },
    { ticker: 'JPM', name: 'JPMorgan Chase & Co', weight: 0.014 },
    { ticker: 'LLY', name: 'Eli Lilly & Co', weight: 0.013 },
    { ticker: 'V', name: 'Visa Inc', weight: 0.012 },
    { ticker: 'XOM', name: 'Exxon Mobil Corp', weight: 0.011 },
    { ticker: 'UNH', name: 'UnitedHealth Group Inc', weight: 0.01 },
  ]),

  SPY: fund('SPY', 'SPDR S&P 500 ETF Trust', '2026-05-30', [
    { ticker: 'AAPL', name: 'Apple Inc', weight: 0.071 },
    { ticker: 'MSFT', name: 'Microsoft Corp', weight: 0.065 },
    { ticker: 'NVDA', name: 'NVIDIA Corp', weight: 0.06 },
    { ticker: 'AMZN', name: 'Amazon.com Inc', weight: 0.038 },
    { ticker: 'META', name: 'Meta Platforms Inc', weight: 0.024 },
    { ticker: 'GOOGL', name: 'Alphabet Inc Class A', weight: 0.022 },
    { ticker: 'GOOG', name: 'Alphabet Inc Class C', weight: 0.019 },
    { ticker: 'AVGO', name: 'Broadcom Inc', weight: 0.018 },
    { ticker: 'BRK.B', name: 'Berkshire Hathaway Inc Class B', weight: 0.017 },
    { ticker: 'TSLA', name: 'Tesla Inc', weight: 0.015 },
    { ticker: 'JPM', name: 'JPMorgan Chase & Co', weight: 0.014 },
    { ticker: 'LLY', name: 'Eli Lilly & Co', weight: 0.013 },
    { ticker: 'V', name: 'Visa Inc', weight: 0.012 },
    { ticker: 'XOM', name: 'Exxon Mobil Corp', weight: 0.011 },
    { ticker: 'UNH', name: 'UnitedHealth Group Inc', weight: 0.01 },
  ]),

  QQQ: fund('QQQ', 'Invesco QQQ Trust', '2026-05-30', [
    { ticker: 'AAPL', name: 'Apple Inc', weight: 0.086 },
    { ticker: 'MSFT', name: 'Microsoft Corp', weight: 0.079 },
    { ticker: 'NVDA', name: 'NVIDIA Corp', weight: 0.074 },
    { ticker: 'AMZN', name: 'Amazon.com Inc', weight: 0.052 },
    { ticker: 'AVGO', name: 'Broadcom Inc', weight: 0.047 },
    { ticker: 'META', name: 'Meta Platforms Inc', weight: 0.045 },
    { ticker: 'GOOGL', name: 'Alphabet Inc Class A', weight: 0.029 },
    { ticker: 'GOOG', name: 'Alphabet Inc Class C', weight: 0.027 },
    { ticker: 'TSLA', name: 'Tesla Inc', weight: 0.026 },
    { ticker: 'COST', name: 'Costco Wholesale Corp', weight: 0.025 },
    { ticker: 'NFLX', name: 'Netflix Inc', weight: 0.022 },
    { ticker: 'TMUS', name: 'T-Mobile US Inc', weight: 0.019 },
    { ticker: 'AMD', name: 'Advanced Micro Devices Inc', weight: 0.017 },
    { ticker: 'PEP', name: 'PepsiCo Inc', weight: 0.016 },
    { ticker: 'CSCO', name: 'Cisco Systems Inc', weight: 0.015 },
  ]),

  'BRK.B': fund('BRK.B', 'Berkshire Hathaway Inc Class B', '2026-05-30', [
    { ticker: 'BRK.B', name: 'Berkshire Hathaway Inc Class B', weight: 1 },
  ]),
};

export const FIXTURE_TICKERS = Object.keys(FIXTURES);

export function getFixture(ticker) {
  const key = String(ticker || '').toUpperCase().trim();
  const aliases = {
    BRK: 'BRK.B',
    BRKB: 'BRK.B',
    'BRK-B': 'BRK.B',
    'BRK/B': 'BRK.B',
    BERKSHIRE: 'BRK.B',
  };
  return FIXTURES[key] || FIXTURES[aliases[key]] || null;
}
