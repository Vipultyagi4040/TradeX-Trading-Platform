# ADR-004: MongoDB Transactions, Conditional Updates, Idempotency & Job Locking

- **Status:** Accepted
- **Date:** 2026-11-25
- **Deciders:** Project Owner, Lead Architect

## Context

In a trading engine, concurrent requests (e.g., two parallel `POST /orders` calls, simultaneous cancel + fill, or duplicate network retries) can cause double-spends, negative cash, negative share holdings, or duplicate trades if handled via naive read-modify-write logic.

## Decision

1. **MongoDB Replica Set Required in All Environments:**
   - Multi-document ACID transactions (`session.withTransaction`) require a MongoDB replica set.
   - Local development and CI/integration tests use a single-node replica set (`rs0`) via `docker-compose.yml` (or `MongoMemoryReplSet` if used in isolated tests, with `_test` DB name guard).
   - Transient transaction errors (`TransientTransactionError`, `UnknownTransactionCommitResult`) retry up to 3 attempts inside a dedicated transaction helper.

2. **Conditional Atomic Updates Inside Transactions (Never Trust Pre-Reads):**
   - **Market BUY:** `portfolios.updateOne({ userId, $expr: { $gte: [{ $subtract: ['$cash', '$reservedCash'] }, total] } }, { $inc: { cash: -total, version: 1 } })` — `matchedCount === 0` aborts with `INSUFFICIENT_FUNDS`.
   - **Market SELL:** `holdings.updateOne({ userId, symbol, $expr: { $gte: [{ $subtract: ['$quantity', '$lockedQuantity'] }, qty] } }, { $inc: { quantity: -qty } })` — `matchedCount === 0` aborts with `INSUFFICIENT_SHARES`.
   - **Limit BUY / SELL Placement:** atomically increment `reservedCash` or `lockedQuantity` with the same `$expr` availability guard.
   - **Cancel / Expire:** `orders.findOneAndUpdate({ _id, userId, status: { $in: ['PENDING', 'OPEN'] } }, { $set: { status: targetStatus, ... } })` inside a transaction that simultaneously releases `reservedCash` (`RELEASE` ledger entry) or `lockedQuantity`.
   - **Defense-in-Depth:** MongoDB `$jsonSchema` validators enforce `cash >= 0`, `reservedCash >= 0`, `quantity >= 0`, `lockedQuantity >= 0` at the storage engine level.

3. **Idempotency (`POST /orders`):**
   - Client sends required `Idempotency-Key` header (8–64 chars).
   - Unique partial/sparse index on `{ userId, idempotencyKey }` combined with a deterministic SHA-256 payload hash:
     - Same key + same payload hash → return original stored order response without re-executing.
     - Same key + different payload hash → reject with `409 IDEMPOTENCY_KEY_REUSED`.

4. **Multi-Instance Safe Job Claiming (`executionLock`):**
   - Limit-order matcher claims eligible `OPEN` orders via `findOneAndUpdate` setting `executionLock: { by: workerId, at: now }` only where `executionLock` is null or stale (`at < now - 60s`), ordered by `createdAt` asc, `_id` asc.
   - Inside the execution transaction, the order's `status === 'OPEN'` is re-verified conditionally (`OPEN -> EXECUTED`) and a unique `executionId` prevents duplicate `trades` or `transactions` records on retries.

5. **Immutable Ledger & Reconciliation:**
   - `trades` and `transactions` repositories expose only create and read operations; Mongoose middleware rejects `update*` and `delete*` calls.
   - Each ledger row carries a per-user monotonically increasing `sequence` (`{ userId, sequence }` unique index).
   - A reconciliation job verifies `portfolios.cash === Σ ledger movements` and logs an alert + `auditlogs` entry on any mismatch.

## Consequences

- **Positive:** Guarantees financial invariants (`availableCash >= 0`, `availableShares >= 0`, exactly-once limit fills, zero double-spend under concurrency).
- **Negative:** Requires replica-set MongoDB even for local setup (handled by `docker-compose.yml` in Phase 2) and careful error handling for transaction write conflicts.
