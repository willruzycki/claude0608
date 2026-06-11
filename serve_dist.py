#!/usr/bin/env python3
"""Local static server for the built dist/ plus an FMP holdings proxy.

This keeps the API key out of browser JavaScript, serves the already-built app
without Vite/esbuild, and caches FMP holdings on disk so previously loaded
tickers remain usable when offline.
"""
import http.server
import csv
import html
import io
import json
import os
import re
import socket
import socketserver
import time
import urllib.error
import urllib.parse
import urllib.request

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "dist")
CACHE_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), ".fmp-cache")
PORT = 5173
FMP_BASE = "https://financialmodelingprep.com"
FAST_MODE = "fast"
FULL_MODE = "full"
FULL_SOURCE = "full_issuer_holdings"
FAST_SOURCE = "top25_estimate"
NON_EQUITY_PATTERNS = re.compile(
    r"\b(CASH|MONEY MARKET|COLLATERAL|FUTURE|FUTURES|SWAP|OPTION|OPTIONS|"
    r"TREASURY BILL|T-BILL|T BILL|REPO|REVERSE REPURCHASE|FORWARD|WARRANT)\b",
    re.IGNORECASE,
)


ISSUER_TICKERS = {
    "spdr": {
        "SPY",
        "SPYM",
        "DIA",
        "MDY",
        "XLK",
        "XLF",
        "XLV",
        "XLE",
        "XLI",
        "XLC",
        "SPYG",
        "SPYV",
        "SPYD",
        "RSP",
    },
    "invesco": {"QQQ", "QQQM", "RSP"},
    "vanguard": {
        "VOO",
        "VTI",
        "VUG",
        "VTV",
        "VXUS",
        "VEA",
        "VWO",
        "VGT",
        "VIG",
        "VO",
        "VB",
        "VT",
        "VV",
        "VNQ",
        "VBR",
        "VGK",
        "MGK",
        "VXF",
        "BND",
        "BNDX",
        "VCIT",
        "BSV",
        "VTEB",
        "VCSH",
        "VGIT",
        "BIV",
        "VGSH",
    },
    "ishares": {
        "IVV",
        "IWM",
        "IWF",
        "AGG",
        "IEFA",
        "IEMG",
        "IJH",
        "IJR",
        "IAU",
        "ITOT",
        "EFA",
        "IWD",
        "IVW",
        "IXUS",
        "IBIT",
        "QUAL",
        "IVE",
        "IWR",
        "IEF",
        "SLV",
        "IWB",
        "TLT",
        "MUB",
        "MBB",
        "DGRO",
        "IUSB",
        "GOVT",
        "EFV",
        "LQD",
        "EEM",
        "IDEV",
        "ACWI",
        "OEF",
        "IUSG",
        "USHY",
    },
    "schwab": {"SCHD", "SCHG", "SCHX", "SCHF", "SCHB"},
    "first_trust": {"QTEC"},
}


ISSUER_NAMES = {
    "spdr": "State Street / SPDR",
    "invesco": "Invesco",
    "vanguard": "Vanguard",
    "ishares": "iShares / BlackRock",
    "schwab": "Schwab",
    "first_trust": "First Trust",
}


def load_env():
    env_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), ".env")
    if not os.path.isfile(env_path):
        return
    with open(env_path, "r", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


def safe_part(value):
    return re.sub(r"[^A-Za-z0-9_.-]+", "_", str(value or "unknown"))


def cache_path(ticker, mode, source="latest", as_of="latest"):
    return os.path.join(
        CACHE_DIR,
        f"{safe_part(ticker)}__{safe_part(mode)}__{safe_part(source)}__{safe_part(as_of)}.json",
    )


def coverage_of(holdings):
    total = sum(
        (h.get("weight") or 0)
        for h in holdings
        if h.get("ticker") and not h.get("excluded")
    )
    return min(1, total)


def normalize_ticker(ticker):
    value = str(ticker or "").upper().strip()
    value = value.replace("$", "").replace(" ", ".")
    brk_aliases = {"BRK/B", "BRK-B", "BRK.B", "BRK.B.", "BRKB", "BRK B"}
    if value in brk_aliases:
        return "BRK.B"
    return value or None


def issuer_key_for(ticker, name):
    normalized = normalize_ticker(ticker)
    norm_name = re.sub(r"\s+", " ", str(name or "").upper()).strip()
    if normalized in {"GOOG", "GOOGL"} or "ALPHABET" in norm_name:
        return "issuer:ALPHABET"
    if normalized in {"BRK.A", "BRK.B"} or "BERKSHIRE HATHAWAY" in norm_name:
        return "issuer:BERKSHIRE HATHAWAY"
    return f"issuer:{normalized or norm_name}"


def classify_holding(ticker, name, sector=None):
    text = f"{ticker or ''} {name or ''} {sector or ''}"
    if not ticker or NON_EQUITY_PATTERNS.search(text):
        return "non_equity_or_unmapped"
    return "equity"


def normalized_holding(
    fund_ticker,
    holding_ticker,
    holding_name,
    weight,
    *,
    cusip=None,
    isin=None,
    sector=None,
    shares=None,
    market_value=None,
    as_of_date=None,
    source_name=None,
    source_url=None,
    data_mode=FAST_SOURCE,
):
    ticker = normalize_ticker(holding_ticker)
    holding_type = classify_holding(ticker, holding_name, sector)
    excluded = holding_type != "equity"
    return {
        "fund_ticker": fund_ticker,
        "holding_ticker": ticker,
        "holding_name": holding_name or "",
        "cusip": cusip or None,
        "isin": isin or None,
        "sector": sector or None,
        "weight_pct": weight * 100,
        "weight": weight,
        "shares": shares,
        "market_value": market_value,
        "as_of_date": as_of_date,
        "source_name": source_name,
        "source_url": source_url,
        "data_mode": data_mode,
        "holding_type": holding_type,
        "excluded": excluded,
        "issuerKey": issuer_key_for(ticker, holding_name),
        # Compatibility fields consumed by the React math/UI.
        "ticker": ticker,
        "name": holding_name or "",
    }


def normalize_rows(rows, fund_ticker, source_name="FMP", source_url=None, data_mode=FAST_SOURCE, as_of_date=None):
    if not isinstance(rows, list):
        return []
    normalized = []
    for row in rows:
        ticker = row.get("asset") or row.get("symbol") or row.get("ticker")
        name = row.get("name") or row.get("securityName") or row.get("holdingName") or ""
        raw = row.get("weightPercentage", row.get("weight", row.get("weightPct")))
        try:
            weight = float(raw or 0)
        except (TypeError, ValueError):
            weight = 0
        if weight > 1.0000001:
            weight = weight / 100
        if weight > 0 or ticker or name:
            normalized.append(
                normalized_holding(
                    fund_ticker,
                    ticker,
                    name,
                    weight,
                    cusip=row.get("cusip"),
                    isin=row.get("isin"),
                    sector=row.get("sector"),
                    shares=row.get("shares"),
                    market_value=row.get("marketValue") or row.get("market_value"),
                    as_of_date=as_of_date,
                    source_name=source_name,
                    source_url=source_url,
                    data_mode=data_mode,
                )
            )
    return normalized


def read_cached(ticker, mode, source=None):
    if not os.path.isdir(CACHE_DIR):
        return None
    prefix = f"{safe_part(ticker)}__{safe_part(mode)}__"
    candidates = [
        os.path.join(CACHE_DIR, name)
        for name in os.listdir(CACHE_DIR)
        if name.startswith(prefix)
        and name.endswith(".json")
        and (source is None or f"__{safe_part(source)}__" in name)
    ]
    if not candidates:
        return None
    candidates.sort(key=lambda p: os.path.getmtime(p), reverse=True)
    with open(candidates[0], "r", encoding="utf-8") as f:
        return json.load(f)


def write_cached(ticker, mode, payload):
    os.makedirs(CACHE_DIR, exist_ok=True)
    source = payload.get("source") or payload.get("dataMode") or "unknown"
    as_of = payload.get("asOf") or "unknown-date"
    with open(cache_path(ticker, mode, source, as_of), "w", encoding="utf-8") as f:
        json.dump(payload, f, indent=2, sort_keys=True)


def fetch_json(url):
    req = urllib.request.Request(url, headers={"User-Agent": "etf-overlap-local/1.0"})
    with urllib.request.urlopen(req, timeout=20) as res:
        return json.loads(res.read().decode("utf-8"))


def fetch_json_text(url):
    req = urllib.request.Request(url, headers={"User-Agent": "etf-overlap-local/1.0"})
    with urllib.request.urlopen(req, timeout=20) as res:
        return res.read().decode("utf-8")


def parse_number(value):
    if value is None:
        return None
    text = str(value).strip().replace(",", "").replace("$", "").replace("%", "")
    if text in {"", "-", "--", "N/A"}:
        return None
    try:
        return float(text)
    except ValueError:
        return None


def pick(row, names):
    lower = {str(k).strip().lower(): v for k, v in row.items()}
    for name in names:
        value = lower.get(name.lower())
        if value not in (None, ""):
            return value
    return None


def issuer_for_ticker(ticker):
    ticker = normalize_ticker(ticker)
    for issuer, tickers in ISSUER_TICKERS.items():
        if ticker in tickers:
            return issuer
    return None


def official_source_url(issuer, ticker):
    t = urllib.parse.quote(ticker)
    if issuer == "spdr":
        slugs = {
            "SPY": "spdr-sp-500-etf-trust-spy",
            "DIA": "spdr-dow-jones-industrial-average-etf-trust-dia",
            "MDY": "spdr-sp-midcap-400-etf-trust-mdy",
            "XLK": "the-technology-select-sector-spdr-fund-xlk",
            "XLF": "the-financial-select-sector-spdr-fund-xlf",
            "XLV": "the-health-care-select-sector-spdr-fund-xlv",
            "XLE": "the-energy-select-sector-spdr-fund-xle",
            "XLI": "the-industrial-select-sector-spdr-fund-xli",
            "XLC": "the-communication-services-select-sector-spdr-fund-xlc",
        }
        slug = slugs.get(ticker)
        if slug:
            return f"https://www.ssga.com/us/en/intermediary/etfs/funds/{slug}"
        return f"https://www.ssga.com/us/en/intermediary/etfs/fund-finder?search={t}"
    if issuer == "invesco":
        return f"https://www.invesco.com/us/financial-products/etfs/holdings?audienceType=Investor&ticker={t}"
    if issuer == "vanguard":
        return f"https://investor.vanguard.com/investment-products/etfs/profile/{t}#portfolio-composition"
    if issuer == "ishares":
        return f"https://www.ishares.com/us/products/etf-product-list#tickerSearch={t}"
    if issuer == "schwab":
        return f"https://www.schwabassetmanagement.com/products/{t}"
    if issuer == "first_trust":
        return f"https://www.ftportfolios.com/Retail/Etf/EtfHoldings.aspx?Ticker={t}"
    return None


def candidate_urls_from_page(base_url, text, ticker):
    urls = []
    for match in re.finditer(r'href=["\']([^"\']+)["\']', text, re.IGNORECASE):
        href = html.unescape(match.group(1))
        lower = href.lower()
        if (
            ("holding" in lower or ticker.lower() in lower)
            and any(ext in lower for ext in [".csv", ".xls", ".xlsx", "filetype=csv", "datatype=fund"])
        ):
            urls.append(urllib.parse.urljoin(base_url, href))
    for match in re.finditer(r'https?://[^"\']+', text):
        url = html.unescape(match.group(0))
        lower = url.lower()
        if (
            ("holding" in lower or ticker.lower() in lower)
            and any(ext in lower for ext in [".csv", ".xls", ".xlsx", "filetype=csv", "datatype=fund"])
        ):
            urls.append(url)
    deduped = []
    for url in urls:
        if url not in deduped:
            deduped.append(url)
    return deduped[:10]


def rows_from_csv_text(text):
    lines = text.splitlines()
    for start in range(min(len(lines), 30)):
        sample = "\n".join(lines[start:])
        try:
            rows = list(csv.DictReader(io.StringIO(sample)))
        except csv.Error:
            continue
        if not rows:
            continue
        fields = [str(f or "").lower() for f in rows[0].keys()]
        has_weight = any("weight" in f or "% of" in f for f in fields)
        has_name = any(
            f in {"name", "holding name", "security name", "description", "asset name"}
            for f in fields
        )
        if has_weight and has_name:
            return rows
    return []


def normalize_csv_holdings(rows, fund_ticker, issuer, source_url):
    holdings = []
    as_of = None
    for row in rows:
        ticker = pick(row, ["Ticker", "Symbol", "Holding Ticker", "Local Ticker"])
        name = pick(row, ["Name", "Holding Name", "Security Name", "Description", "Asset Name"])
        raw_weight = pick(
            row,
            [
                "Weight",
                "Weight (%)",
                "% Weight",
                "Market Value Weight",
                "Percent of Fund",
                "% of Fund",
                "Fund Weight",
            ],
        )
        weight_num = parse_number(raw_weight)
        if weight_num is None:
            continue
        weight = weight_num / 100 if weight_num > 1.0000001 else weight_num
        row_as_of = pick(row, ["As Of", "As of Date", "Date"])
        as_of = as_of or row_as_of
        holdings.append(
            normalized_holding(
                fund_ticker,
                ticker,
                name,
                weight,
                cusip=pick(row, ["CUSIP", "Cusip"]),
                isin=pick(row, ["ISIN", "Isin"]),
                sector=pick(row, ["Sector", "GICS Sector", "Market Sector"]),
                shares=parse_number(pick(row, ["Shares", "Quantity", "Shares Held"])),
                market_value=parse_number(pick(row, ["Market Value", "MarketValue", "Market Value ($)"])),
                as_of_date=row_as_of,
                source_name=ISSUER_NAMES.get(issuer, issuer),
                source_url=source_url,
                data_mode=FULL_SOURCE,
            )
        )
    return holdings, as_of


def fetch_official_issuer(ticker):
    issuer = issuer_for_ticker(ticker)
    if not issuer:
        return None
    source_url = official_source_url(issuer, ticker)
    if not source_url:
        return None
    try:
        page_text = fetch_json_text(source_url)
    except (urllib.error.URLError, TimeoutError):
        return None

    candidates = candidate_urls_from_page(source_url, page_text, ticker)
    for url in candidates:
        if ".xlsx" in url.lower() or ".xls" in url.lower():
            continue
        try:
            text = fetch_json_text(url)
        except (urllib.error.URLError, TimeoutError):
            continue
        rows = rows_from_csv_text(text)
        holdings, as_of = normalize_csv_holdings(rows, ticker, issuer, url)
        if holdings and len(holdings) > 25:
            return {
                "ticker": ticker,
                "name": ticker,
                "asOf": as_of,
                "source": "issuer-full",
                "sourceName": ISSUER_NAMES.get(issuer, issuer),
                "sourceUrl": url,
                "dataMode": FULL_SOURCE,
                "modeLabel": "Full issuer holdings",
                "coverage": coverage_of(holdings),
                "holdings": [h for h in holdings if not h.get("excluded")],
                "unmappedHoldings": [h for h in holdings if h.get("excluded")],
                "cachedAt": int(time.time()),
            }
    return None


def fetch_fmp(ticker, key):
    attempts = [
        f"{FMP_BASE}/stable/etf/holdings?symbol={urllib.parse.quote(ticker)}&apikey={urllib.parse.quote(key)}",
        f"{FMP_BASE}/api/v3/etf-holder/{urllib.parse.quote(ticker)}?apikey={urllib.parse.quote(key)}",
    ]
    for url in attempts:
        try:
            data = fetch_json(url)
        except (urllib.error.URLError, TimeoutError, json.JSONDecodeError):
            continue
        rows = data if isinstance(data, list) else data.get("holdings", [])
        as_of = None
        if rows and isinstance(rows[0], dict):
            as_of = rows[0].get("updated") or rows[0].get("date") or rows[0].get("lastUpdated")
        holdings = normalize_rows(
            rows,
            ticker,
            source_name="Financial Modeling Prep",
            source_url=url.replace(key, "[redacted]"),
            data_mode=FULL_SOURCE,
            as_of_date=as_of,
        )
        if holdings:
            return {
                "ticker": ticker,
                "name": ticker,
                "asOf": as_of,
                "source": "fmp-live",
                "sourceName": "Financial Modeling Prep",
                "sourceUrl": url.replace(key, "[redacted]"),
                "dataMode": FULL_SOURCE,
                "modeLabel": "Full issuer holdings",
                "coverage": coverage_of(holdings),
                "holdings": [h for h in holdings if not h.get("excluded")],
                "unmappedHoldings": [h for h in holdings if h.get("excluded")],
                "cachedAt": int(time.time()),
            }
    return None


def parse_stockanalysis_date(text):
    match = re.search(r'date:"([^"]+)"', text)
    return html.unescape(match.group(1)) if match else None


def parse_stockanalysis_name(text, ticker):
    pattern = rf'symbol:"{re.escape(ticker)}".*?name:"([^"]+)"'
    match = re.search(pattern, text, re.IGNORECASE)
    return html.unescape(match.group(1)) if match else ticker


def fetch_stockanalysis(ticker):
    # Public pages expose the top 25 holdings without login. That is not the
    # full portfolio, but it is current market data and much better than stale
    # demo fixtures for personal local comparisons.
    url = f"https://stockanalysis.com/etf/{urllib.parse.quote(ticker.lower())}/holdings/"
    try:
        text = fetch_json_text(url)
    except (urllib.error.URLError, TimeoutError):
        return None

    holdings = []
    row_pattern = re.compile(
        r'\{no:\d+,n:"(?P<name>(?:[^"\\]|\\.)*)",s:"\$(?P<ticker>[^"]+)",as:"(?P<weight>[\d.]+)%"'
    )
    for match in row_pattern.finditer(text):
        try:
            weight = float(match.group("weight")) / 100
        except ValueError:
            continue
        holdings.append(
            normalized_holding(
                ticker,
                html.unescape(match.group("ticker")).upper(),
                html.unescape(match.group("name").replace('\\"', '"')),
                weight,
                as_of_date=parse_stockanalysis_date(text),
                source_name="StockAnalysis",
                source_url=url,
                data_mode=FAST_SOURCE,
            )
        )

    if not holdings:
        return None

    return {
        "ticker": ticker,
        "name": parse_stockanalysis_name(text, ticker),
        "asOf": parse_stockanalysis_date(text),
        "source": "stockanalysis-top25",
        "sourceName": "StockAnalysis",
        "sourceUrl": url,
        "dataMode": FAST_SOURCE,
        "modeLabel": "Top-25 estimate only",
        "coverage": coverage_of(holdings),
        "holdings": [h for h in holdings if not h.get("excluded")],
        "unmappedHoldings": [h for h in holdings if h.get("excluded")],
        "cachedAt": int(time.time()),
    }


def single_stock_payload(ticker):
    aliases = {
        "BRK": "BRK.B",
        "BRKB": "BRK.B",
        "BRK-B": "BRK.B",
        "BRK/B": "BRK.B",
        "BERKSHIRE": "BRK.B",
    }
    canonical = aliases.get(ticker, ticker)
    if canonical != "BRK.B":
        return None
    return {
        "ticker": "BRK.B",
        "name": "Berkshire Hathaway Inc Class B",
        "asOf": None,
        "source": "single-stock",
        "sourceName": "Manual single-stock model",
        "sourceUrl": None,
        "dataMode": FULL_SOURCE,
        "modeLabel": "Full issuer holdings",
        "coverage": 1,
        "holdings": [
            normalized_holding(
                "BRK.B",
                "BRK.B",
                "Berkshire Hathaway Inc Class B",
                1,
                source_name="Manual single-stock model",
                data_mode=FULL_SOURCE,
            )
        ],
        "unmappedHoldings": [],
        "cachedAt": int(time.time()),
    }


def fallback_to_fast(ticker, reason):
    public = fetch_stockanalysis(ticker)
    if public:
        public["fallback"] = True
        public["fallbackReason"] = reason
        public["modeLabel"] = "Fallback: top-25 estimate"
        write_cached(ticker, FULL_MODE, public)
        return public
    cached = read_cached(ticker, FAST_MODE)
    if cached:
        cached["source"] = "stockanalysis-cache"
        cached["fallback"] = True
        cached["fallbackReason"] = reason
        cached["modeLabel"] = "Fallback: top-25 estimate"
        return cached
    return None


def holdings_payload(ticker, mode=FAST_MODE, refresh=False):
    stock = single_stock_payload(ticker)
    if stock:
        write_cached(ticker, mode, stock)
        return stock

    if not refresh:
        cached = read_cached(ticker, mode)
        if cached:
            cached["source"] = "issuer-cache" if mode == FULL_MODE else "stockanalysis-cache"
            if mode == FAST_MODE:
                cached["fallback"] = False
                cached.pop("fallbackReason", None)
                cached["modeLabel"] = "Top-25 estimate only"
            return cached

    if mode == FULL_MODE:
        official = fetch_official_issuer(ticker)
        if official:
            write_cached(ticker, FULL_MODE, official)
            return official

        key = os.environ.get("FMP_API_KEY", "").strip()
        if key:
            live = fetch_fmp(ticker, key)
            if live:
                write_cached(ticker, FULL_MODE, live)
                return live

        cached_full = read_cached(ticker, FULL_MODE)
        if cached_full:
            cached_full["source"] = "issuer-cache"
            return cached_full

        return fallback_to_fast(ticker, "Full issuer holdings unavailable")

    public = fetch_stockanalysis(ticker)
    if public:
        write_cached(ticker, FAST_MODE, public)
        return public

    cached = read_cached(ticker, FAST_MODE)
    if cached:
        cached["source"] = "stockanalysis-cache"
        cached["fallback"] = False
        cached.pop("fallbackReason", None)
        cached["modeLabel"] = "Top-25 estimate only"
        return cached

    return None


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {
        "": "application/octet-stream",
        ".html": "text/html; charset=utf-8",
        ".js": "text/javascript",
        ".mjs": "text/javascript",
        ".css": "text/css",
        ".json": "application/json",
        ".svg": "image/svg+xml",
        ".map": "application/json",
        ".ico": "image/x-icon",
    }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def do_GET(self):
        path = self.path.split("?", 1)[0]
        if path == "/api/holdings":
            return self.handle_holdings()
        full = os.path.join(ROOT, path.lstrip("/"))
        # SPA fallback: anything that isn't a real asset file -> index.html
        if path != "/" and not os.path.isfile(full):
            self.path = "/index.html"
        return super().do_GET()

    def send_json(self, status, payload):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def handle_holdings(self):
        query = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
        ticker = (query.get("ticker", [""])[0] or "").upper().strip()
        mode = (query.get("mode", [FAST_MODE])[0] or FAST_MODE).lower().strip()
        refresh = (query.get("refresh", ["0"])[0] or "0").lower() in {"1", "true", "yes"}
        if mode not in {FAST_MODE, FULL_MODE}:
            mode = FAST_MODE
        if not ticker:
            return self.send_json(400, {"error": "Missing ?ticker="})
        payload = holdings_payload(ticker, mode=mode, refresh=refresh)
        if not payload:
            return self.send_json(
                404,
                {
                    "error": (
                        f'No holdings for "{ticker}". Try Fast Estimate Mode, refresh while online, '
                        "or use BRK.B for Berkshire."
                    )
                },
            )
        return self.send_json(200, payload)


class DualStackServer(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True
    address_family = socket.AF_INET6

    def server_bind(self):
        # Accept both IPv4 and IPv6 (so localhost works whether it resolves to
        # 127.0.0.1 or ::1).
        self.socket.setsockopt(socket.IPPROTO_IPV6, socket.IPV6_V6ONLY, 0)
        super().server_bind()


load_env()

with DualStackServer(("::", PORT), Handler) as httpd:
    print(f"serving dist on http://localhost:{PORT}")
    print("holdings source: FMP live with local cache" if os.environ.get("FMP_API_KEY") else "holdings source: cache only")
    httpd.serve_forever()
