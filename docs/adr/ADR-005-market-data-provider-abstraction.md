# ADR-005: Market Data Provider Abstraction, Resilience & Honest Labelling

- **Status:** Accepted (**MockProvider only** for MVP — confirmed 2026-11-25)
- **Date:** 2026-11-25
- **Deciders:** Project Owner, Lead Architect

## Context

Paper-trading platforms face strict external API rate limits, licensing restrictions, outages, and latency spikes. Furthermore, users must never be misled into believing simulated or stale prices are live exchange quotes.

## Decision

1. **Provider Interface (`server/src/providers/market/`):**
   - Business logic depends strictly on the provider contract:
     - `getQuote(symbol)`
     - `getQuotes(symbols)`
     - `getHistory(symbol, range, interval)`
     - `getCompanyProfile(symbol)`
     - `getMarketStatus()`
     - `search(query)`
   - Provider implementation selected via `MARKET_PROVIDER` environment variable (default: `mock`).
   - All provider responses are validated with Zod before entering services/cache.

2. **Default `MockProvider`:**
   - Deterministic seeded random walk generating realistic OHLCV history and intraday tick updates for seeded catalog symbols (`stocks` collection).
   - Every quote is explicitly tagged `source: 'SIMULATED'`.
   - Simulated market session defaults to Mon–Fri 09:30–16:00 `America/New_York` (with admin/env market-hours override option for testing/demos).

3. **Resilience Controls (`MarketDataService`):**
   - **Caching & Request Coalescing:** In-memory cache (Redis-ready interface) with TTLs: quotes 5–15 s, intraday history 5 min, daily+ history 1 h, company profile 24 h. Concurrent requests for the same symbol share one in-flight provider promise.
   - **Rate-Limit Budget:** Token bucket configured from `MARKET_RATE_LIMIT_PER_MIN`.
   - **Timeouts, Retries & Circuit Breaker:** 5 s request timeout, up to 2 retries with exponential backoff + jitter on transient failures (`429`/`5xx`/network timeout), circuit breaker opening after 5 failures in 30 s with a 30 s half-open probe.

4. **Staleness & Trading Safety (`TR-STALE`):**
   - Quotes compute `isStale = (now - asOf) > STALE_QUOTE_SECONDS` (default 60 s during market hours).
   - On provider failure: return last cached quote flagged `isStale: true` (badge `STALE`) if available; otherwise return `503 PROVIDER_UNAVAILABLE` (never fabricate zero or fake fallback prices when a real provider is configured).
   - **Market orders** reject with `422 PRICE_UNAVAILABLE` if quote is missing or stale.
   - **Limit orders** remain `OPEN` and do not execute against stale or missing quotes.

## Finalized Decision (Confirmed 2026-11-25)

- **Selected MVP Provider:** **MockProvider only (`MARKET_PROVIDER=mock`)**. All quotes carry `source: 'SIMULATED'` (or `'STALE'` when stale) and follow the documented interface so a real `LIVE-DELAYED` adapter can be plugged in post-MVP without touching trading/portfolio logic.

## Consequences

- **Positive:** Development, CI, and demos work offline and deterministically with `MockProvider`; swapping or adding a real provider affects only one adapter module.
- **Negative:** When a real provider is enabled, free-tier rate limits may trigger `STALE` badges under heavy usage — mitigated by caching, request coalescing, and batching.
