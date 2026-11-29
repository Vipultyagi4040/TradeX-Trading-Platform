# Market Data Providers (Phase 5 Documentation)

## Active MVP Provider: `MockProvider`

- **Config:** `MARKET_PROVIDER=mock` (default)
- **Source Badge:** `SIMULATED` (or `STALE` when cached fallback exceeds `STALE_QUOTE_SECONDS`)
- **Delay:** None (synthetic simulated ticks; **not real exchange data**)
- **Rate Limits:** None externally; `MarketDataService` enforces the internal token bucket (`MARKET_RATE_LIMIT_PER_MIN`), 5 s timeout, 2 retries with exponential backoff + jitter, and a circuit breaker (5 failures / 30 s → 30 s cooldown).
- **Market Session Schedule:** Mon–Fri `09:30–16:00 America/New_York` (overridable via `settings.marketHoursOverride` = `'always_open' | 'always_closed' | 'default'`).
- **Disclaimer Requirement:** Every quote response carries `source` and `asOf` ISO-8601 UTC timestamp, and the UI must show the `"Paper trading — simulated"` banner and source badge.

## Adding a Real Provider Adapter Later

Implement the `MarketDataProvider` contract in `server/src/providers/market/`:

- `getQuote(symbol)`
- `getQuotes(symbols)`
- `getHistory(symbol, range, interval)`
- `getCompanyProfile(symbol)`
- `getMarketStatus()`
- `search(query)`

All external payloads must be validated with Zod and tagged `source: 'LIVE-DELAYED'`. Never fabricate zero or fallback prices when a real provider fails and no cached quote exists (`503 PROVIDER_UNAVAILABLE`).
