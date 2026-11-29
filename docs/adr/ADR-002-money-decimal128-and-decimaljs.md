# ADR-002: Monetary Representation (`Decimal128` + `decimal.js`)

- **Status:** Accepted
- **Date:** 2026-11-25
- **Deciders:** Project Owner, Lead Architect

## Context

IEEE-754 JavaScript `Number` values cannot represent base-10 decimals accurately (`0.1 + 0.2 !== 0.3`), causing rounding drift, failed ledger reconciliations, and balance corruption in financial applications. Because the project uses plain JavaScript without compile-time branded types, runtime discipline and automated checks are critical.

## Decision

1. **Storage (`MongoDB / Mongoose`):**
   - All monetary fields (`cash`, `reservedCash`, `startingCash`, `realizedPnl`, `avgCost`, `totalCost`, `limitPrice`, `reservedAmount`, `commission`, `avgFillPrice`, `price`, `notional`, ledger `amount`, `balanceAfter`, `reservedAfter`) are stored as MongoDB `Decimal128` (`mongoose.Schema.Types.Decimal128`), backed by `$jsonSchema` validation constraints (e.g., non-negative cash/reservedCash/quantity).
   - Mongoose schema getters convert `Decimal128` values to decimal strings cleanly when serialized.

2. **Arithmetic (`decimal.js`):**
   - All money arithmetic is centralized in **one module**: `server/src/utils/money.js`.
   - Configured globally with `Decimal.set({ precision: 28, rounding: Decimal.ROUND_HALF_EVEN })` (banker's rounding).
   - Scale rules:
     - **Cash / ledger / realized P/L / notional at ledger boundary:** rounded to **2 decimal places** (`0.01`).
     - **Share prices / limit prices / average cost (`avgCost`):** rounded to **4 decimal places** (`0.0001`).
   - Commission on BUY is capitalized into `totalCost` and `avgCost`: `(oldTotalCost + notional + commission) / newQty`.

3. **API Serialization:**
   - All monetary values in REST JSON responses and Socket.IO payloads are serialized as **strings** (e.g., `"1234.56"`, `"190.1234"`), never JSON numbers.
   - All monetary inputs (`limitPrice`) are validated via Zod regex/string-or-decimal checks (positive, ≤ 4 decimal places) and converted immediately via `money.js`.

4. **Enforcement:**
   - Business/service/controller code must never use raw JS `+`, `-`, `*`, `/` on money values — all math calls helpers in `server/src/utils/money.js`.
   - `utils/money.js` requires exhaustive unit tests (≥ 95% coverage, including `0.1 + 0.2` edge cases, banker's rounding ties, negative/zero guards, and PRD Section 20.10 fixtures).

## Consequences

- **Positive:** Eliminates floating-point drift; guarantees exact ledger reconciliation (`portfolios.cash === Σ ledger movements`).
- **Negative:** Slight verbosity compared to native JS arithmetic operators; client UI must format/parse string decimals safely for display without performing client-side authoritative math.
- **Mitigations:** Clean named helpers in `money.js` (`addCash`, `subCash`, `mulPriceQty`, `roundCash`, `roundPrice`, `toDecimal128`, `fromDecimal128`, etc.) with thorough JSDoc and unit tests.
