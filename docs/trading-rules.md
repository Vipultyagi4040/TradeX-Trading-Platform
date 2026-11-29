# TradeX Paper-Trading Engine Rules (Phase 7)

1. **Order Types:** `MARKET` and `LIMIT` (`BUY` / `SELL`), whole shares only (`1..1,000,000`).
2. **Execution Prices:** Always derived from the latest fresh server-side quote `P` (`!isStale`). Client prices are never trusted (`MARKET` rejects `limitPrice`).
3. **Staleness Guard (`TR-STALE`):** `MARKET` orders reject with `422 PRICE_UNAVAILABLE` if quote is missing or stale (`now - asOf > STALE_QUOTE_SECONDS`). `LIMIT` orders stay `OPEN` and do not execute on stale prices.
4. **Market Hours:** `MARKET` orders require market session open (`422 MARKET_CLOSED` otherwise). `LIMIT` orders are accepted outside market hours (`DAY` expires at end of next session; `GTC` expires after `orderMaxGtcDays`, default 30).
5. **Fat-Finger & Limits:** `limitPrice` must be `> 0`, `<= 4` decimals, and within `±50%` of the current/last-known price (`422 INVALID_LIMIT_PRICE`). Max `50` open orders per user (`422 TOO_MANY_OPEN_ORDERS`). Max order notional defaults to `1,000,000.00`.
6. **Atomicity & Invariants:** All balance/position updates run inside MongoDB ACID transactions (`runInTransaction`) with conditional `$expr` checks, `Decimal128` + `decimal.js`, `Idempotency-Key`, monotonic ledger `sequence`, and `executionLock` + `executionId` for exactly-once limit fills.
7. **Simulated Fills Disclaimer:** Fills execute instantaneously at the server quote `P` without order-book depth or queue-position simulation.
