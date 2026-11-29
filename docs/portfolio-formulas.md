# TradeX Portfolio Formulas & Ledger Specification

> Implemented in Phase 8 per `PRD.md` Sections 17, 18.6, 20.9, 20.10, and 25.

## 1. Precision & Serialization (TR-MONEY / ADR-002)

- All calculations run inside `server/src/utils/money.js` using `decimal.js` (`precision: 28`, `ROUND_HALF_EVEN`).
- Cash balances, notionals, P/L, and percentages are serialized as fixed 2-decimal strings (`"1234.56"`).
- Share prices, `avgCost`, and `totalCost` are serialized as fixed 4-decimal strings (`"195.0617"`).
- Plain JavaScript numbers are rejected by `toDecimal` and never used for monetary computation.

## 2. Core Valuation Formulas

- **Holding Market Value:** `marketValue(h) = h.quantity * lastPrice`
  - Uses fresh cached/provider quote when available.
  - If quote is stale (`isStale === true`) or provider fails, falls back to `Stock.lastQuote.price` (or `h.avgCost` if no stock quote exists) and flags the holding and summary with `isStale: true` and `priceSource: "STALE"`.
- **Invested Cost Basis:** `invested = Σ h.totalCost`
- **Unrealized P/L:** `unrealizedPnl = roundCash(Σ (marketValue(h) - h.totalCost))`
  - `unrealizedPnlPct = totalCost > 0 ? roundCash((unrealizedPnl / totalCost) * 100) : "0.00"`
- **Portfolio Total Value:** `totalValue = cash + Σ marketValue(h)`
  - `availableCash = cash - reservedCash` (cash reserved for open BUY LIMIT orders remains part of `cash`).
- **Total P/L (Adjustments Neutralized):** `totalPnl = totalValue - (startingCash + netAdjustments)`
  - Ensures simulated admin balance credits (`ADMIN_ADJUSTMENT`) are not reported as trading profit.

## 3. Daily P/L Formula

For each symbol active in holdings or traded since `00:00 America/New_York` today:

- `qtyPriorClose = qtyCurrent - boughtTodayQty + soldTodayQty`
- When `qtyCurrent === 0 && qtyPriorClose === 0` (pure intraday round-trip):
  - `dailyPnl(S) = Σ_sells (qty * fillPrice - commission) - Σ_buys (qty * fillPrice + commission)`
- Otherwise, `previousClose` is required. If unavailable for any open/prior position:
  - `dailyPnl = null`, `dailyPnlPct = null`, `dailyPnlReason = "Previous close price unavailable for one or more positions"`.
- With `previousClose` available:
  - `dailyPnl(S) = qtyPriorClose * (lastPrice - previousClose) + Σ_buys ((lastPrice - fillPrice) * qty - commission) - Σ_sells ((lastPrice - fillPrice) * qty + commission)`
- `dailyPnlPct = baseline > 0 ? (dailyPnl / baseline) * 100 : "0.00"`, where `baseline = totalValue - dailyPnl`.

## 4. Allocation & Performance Series

- **Allocation:** Includes each holding's `marketValue` plus `cash`, rounded via Hamilton largest-remainder method to 2 decimal places so slices sum to `"100.00"` whenever `totalValue > 0`.
- **Performance (`GET /portfolio/performance?range=`):** Reconstructs an estimated historical curve from the user's immutable transaction ledger, trades, and available price history (labelled with a simulation disclaimer).
