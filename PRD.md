# TradeX — Paper-Trading Platform
## Product Requirements Document (PRD) v1.0

| | |
|---|---|
| Status | Approved for implementation (JavaScript ES2022+ override applied; open decisions tracked in `docs/assumptions-and-decisions.md`) |
| Document owner | Product / Architecture |
| Last updated | 2026-11-25 |
| Scope label | **MANDATORY** (MVP) vs **OPTIONAL** (post-MVP) is marked on every requirement |

> **Disclaimer (must appear in the product):** TradeX is an educational paper-trading simulator. No real money moves, no orders are sent to any exchange or broker, and simulated fills are not exchange trades. Market data is either from a named third-party provider (delayed/limited) or clearly labelled simulated data.

**Requirement ID convention:** `FR-*` functional, `NFR-*` non-functional, `SEC-*` security, `TR-*` trading rule. Every ID must map to at least one test (Section 22).

---

## 1. Project Overview

TradeX is a full-stack MERN (JavaScript ES2022+) web application where users practise trading with virtual funds. Users register, browse stocks, view prices and charts, maintain a watchlist, place market and limit orders, and track portfolio performance. Admins manage users, stock availability, monitor orders and review audit logs.

**Architecture:** modular monolith (Express API + MongoDB + Socket.IO) and a separate React SPA. No microservices in MVP.

**Portfolio goal:** demonstrate production-style engineering — RBAC, financial-grade correctness, security-by-design, automated testing, CI/CD.

### 1.1 Assumptions (all must be confirmed or changed at approval)
| # | Assumption |
|---|---|
| A1 | Language is **plain JavaScript (ES2022+)** on both client (React + Vite `.jsx`/`.js`) and server (Node.js ESM `"type": "module"`, `.js`) — no TypeScript anywhere. Compensated with Zod `.strict()` boundary validation, JSDoc on key domain/money functions, strict ESLint rules, and thorough Jest tests. |
| A2 | Base currency is **USD**; starting virtual cash is **100,000.00** (admin-configurable). Single currency in MVP. |
| A3 | Only whole-share quantities in MVP (no fractional shares). |
| A4 | Tests use **Jest** everywhere (including the Vite frontend, via `jest-environment-jsdom` + SWC/Babel transform). Vitest is not used, to honour the stated stack. |
| A5 | Market data MVP default is a **Mock/Simulated provider**; one real provider adapter (e.g., Finnhub, Twelve Data, Alpha Vantage — chosen after verifying current free-tier limits and licensing terms) is added behind the same interface. Provider choice is an open decision (Section 32, R1). |
| A6 | Market hours follow the provider's market status for real data; for simulated data a configurable simulated session (default Mon–Fri 09:30–16:00 America/New_York). |
| A7 | MongoDB runs as a **replica set** (Atlas, or a single-node replica set in Docker for dev/test) because transactions require it. |
| A8 | Email delivery (verification, reset) uses an SMTP/transactional provider; in dev, a local mail catcher. |
| A9 | Commission defaults to 0.00 and is admin-configurable per order. |

### 1.2 External dependencies
MongoDB Atlas; market-data provider API; SMTP/email provider; Vercel (frontend); Render or Railway (backend); GitHub + GitHub Actions; Sentry (or equivalent) for error monitoring; optional Redis.

---

## 2. Product Vision
Be the most credible open-portfolio example of a trading simulator: correct money math, honest data labelling, strict security, and a polished terminal-style UI that a beginner can use to learn without risk.

## 3. Problem Statement
Beginners lack a safe place to practise order types and portfolio tracking; many simulators hide how fills work, mislabel data, or have weak engineering (floating-point money, race conditions, weak auth). Developers building portfolio projects often skip security and testing. TradeX addresses both.

## 4. Goals and Objectives
| ID | Goal | Measure |
|---|---|---|
| G1 | Correct paper-trading engine | 0 failing ledger-reconciliation checks; property tests: cash + position invariants hold after 10,000 randomized concurrent orders |
| G2 | Strong security posture | All SEC-* tests pass; 0 critical/high unmitigated dependency vulns; 0 secrets found by Gitleaks |
| G3 | Quality | ≥80% line/branch coverage on trading, portfolio, auth, authz modules; ≥80% overall as project matures |
| G4 | Performance | See Section 25 |
| G5 | Honest data | Every price shown carries a source badge (`LIVE-DELAYED`, `SIMULATED`, `STALE`) |

**Non-goals (MVP):** real brokerage/exchange integration, real money, margin/short selling, options/crypto/forex, fractional shares, social features, mobile native apps, multi-currency.

## 5. Target Audience
Students and beginner traders (primary); recruiters and engineers reviewing the portfolio (secondary); instructors running classroom trading contests (OPTIONAL future).

## 6. User Personas
1. **Asha, 21, finance student** — wants to practise limit orders, see P/L per holding, and not lose real money. Needs clear order status and explanations.
2. **Rohan, 28, junior developer/trader** — wants fast charts, watchlist, real-time updates, keyboard-friendly trading terminal.
3. **Meera, platform admin** — needs to suspend abusive accounts, disable a delisted symbol, review audit logs and see platform stats.
4. **Recruiter/Reviewer** — wants a live demo, Swagger docs, test reports, CI badges, and a clear README.

---

## 7. User Roles and Permissions

| Capability | Anonymous | USER | ADMIN |
|---|:-:|:-:|:-:|
| View landing page, register, login, reset password | ✔ | ✔ | ✔ |
| View market data / stock details | ✖ | ✔ | ✔ |
| Own watchlist, orders, portfolio, transactions, profile | ✖ | ✔ (own only) | ✔ (own only, if admin also trades) |
| Admin dashboard, user mgmt, stock mgmt, order monitor, audit logs, settings | ✖ | ✖ | ✔ |
| View another user's portfolio/orders | ✖ | ✖ | ✔ read-only via admin endpoints, every access audit-logged |
| Create admin accounts | ✖ | ✖ | ✖ via API; admins are created only by the seed script / CLI using env-provided bootstrap credentials, or promoted by an existing admin (audit-logged, re-authentication required) |

**Authorization invariants (SEC-AZ-*)**
- SEC-AZ-1: Identity and role come only from the verified access token and a server-side user lookup (`req.auth.userId`, role re-read from DB or short-TTL cache). Request bodies/params never supply `userId`, `role`, `isActive` or `balance`.
- SEC-AZ-2: Every protected route has `authenticate` then, where needed, `authorize(role)` middleware. A CI test enumerates all registered routes and fails if any non-public route lacks `authenticate`.
- SEC-AZ-3: Every user-owned query includes the owner in the filter (`{ _id, userId: req.auth.userId }`). A non-owned ID returns **404** (not 403) to avoid existence leaks.
- SEC-AZ-4: Mass-assignment prevention via allow-listed Zod schemas (`.strict()`); unknown keys are rejected.
- SEC-AZ-5: Suspended users cannot authenticate, refresh, place orders; existing sessions are revoked on suspension.
- SEC-AZ-6: Admins cannot suspend/demote themselves or the last remaining active admin.

---

## 8. Functional Requirements (summary index; details in Section 10)

| ID | Requirement | Priority |
|---|---|---|
| FR-AUTH-1…9 | Register, login, logout, refresh, forgot/reset password, email verification, lockout, session list/revoke, change password | MANDATORY (email verification, session list: OPTIONAL-but-recommended) |
| FR-MKT-1…10 | Stock list/search/details/company info/price/%change/market cap/history/trending/gainers-losers/overview | MANDATORY |
| FR-WL-1…4 | Watchlist add/remove/list/live price | MANDATORY |
| FR-TRD-1…10 | Buy/sell, market/limit, cancel, statuses, validation, history | MANDATORY |
| FR-PF-1…8 | Portfolio value, cash, invested, P/L, daily P/L, holdings, allocation, ledger | MANDATORY |
| FR-ADM-1…9 | Stats, user mgmt, stock mgmt, order monitor, suspicious activity flags, audit logs, system settings | MANDATORY (suspicious-activity rules MVP = simple thresholds) |
| FR-RT-1…4 | Real-time price and order updates via Socket.IO | MANDATORY |
| FR-PRF-1…3 | Profile view/update, change password, delete/deactivate own account | MANDATORY (delete: OPTIONAL) |
| FR-NOT-1…2 | In-app notifications (order executed/expired/rejected) | OPTIONAL |

## 9. Non-Functional Requirements

| ID | Requirement |
|---|---|
| NFR-1 | Availability target (demo hosting): best effort; health endpoint monitored. |
| NFR-2 | API p95 latency ≤ 300 ms for reads served from cache/DB, ≤ 500 ms for order placement (excluding provider outage), measured at 50 concurrent users in load test. |
| NFR-3 | Frontend: LCP ≤ 2.5 s, CLS ≤ 0.1, initial JS ≤ 250 KB gzipped (route-level code splitting), Lighthouse performance ≥ 85, accessibility ≥ 90. |
| NFR-4 | Accessibility: WCAG 2.1 AA for core flows (keyboard operation, focus management in dialogs, contrast ≥ 4.5:1, ARIA labels on charts with data-table alternative). |
| NFR-5 | Browser support: latest 2 versions of Chrome, Edge, Firefox, Safari. |
| NFR-6 | Responsive: 360 px – 1920 px widths. |
| NFR-7 | Observability: structured JSON logs with request IDs; no secrets/PII (passwords, tokens, full emails) in logs. |
| NFR-8 | Data durability: Atlas continuous backup / PITR where tier allows, otherwise daily snapshot; restore procedure documented and **tested once before launch**. |
| NFR-9 | Time handling: all timestamps stored UTC ISO-8601. |
| NFR-10 | Maintainability: ESLint/Prettier clean, JSDoc on key domain/money/trading functions, Zod validation at every boundary, cyclomatic complexity ≤ 15 per function (lint rule), ADRs for key decisions. |

---

## 10. Detailed Feature Specifications

### 10.1 Authentication
- **Register (FR-AUTH-1):** email (RFC-valid, normalized lower-case, unique), username (3–30 chars, `[a-zA-Z0-9_]`, unique case-insensitive), password (12–128 chars; must not be in a common/breached list — use a local top-N list or `zxcvbn` score ≥ 3; no composition rules beyond length+strength), display name. Response never reveals whether email already exists beyond a generic "check your email" when verification is enabled. On success: create user (`role=USER`, `status=ACTIVE`), portfolio with starting cash, and ledger entry `INITIAL_CREDIT`, all in one transaction.
- **Login (FR-AUTH-2):** email+password → access token (JWT, 15 min, `HS256` minimum or `RS256`/`EdDSA`, explicit `alg` allow-list, `iss`, `aud`, `sub`, `jti`, `iat`, `exp`) returned in JSON **memory-only** on client; refresh token in HTTP-only cookie. Generic error "Invalid email or password" for unknown email, wrong password, or (while locked) with `423`/`429` + `Retry-After` only after lockout. Constant-time-ish behavior: always run a hash verify against a dummy hash when user not found.
- **Refresh (FR-AUTH-3):** opaque random 256-bit refresh token; **only a SHA-256 hash stored**. Rotation on every use; each token belongs to a `family`. **Reuse detection:** presenting an already-rotated token revokes the whole family and logs `TOKEN_REUSE_DETECTED`. Refresh TTL 7 days sliding with absolute max 30 days.
- **Cookie:** name `__Host-tx_rt` (production), `HttpOnly; Secure; SameSite=Strict; Path=/api/v1/auth` (note: `__Host-` requires `Path=/`; if scoped path is retained, use `__Secure-` prefix instead — implementation decision recorded in ADR-003).
- **CSRF (SEC-CSRF):** because the refresh/logout endpoints use cookies, require (a) `SameSite=Strict`, (b) custom header `X-Requested-With`/double-submit CSRF token on cookie-authenticated endpoints, (c) `Origin` header verified against allow-list. Bearer-token endpoints are not cookie-authenticated and therefore not CSRF-exposed.
- **Logout (FR-AUTH-4):** revoke current refresh family; clear cookie; client discards access token. "Logout all devices" revokes all families (FR-AUTH-8, OPTIONAL).
- **Forgot/reset (FR-AUTH-5):** always returns 202 with generic message. Reset token: 256-bit random, hash stored, TTL 30 min, single-use, invalidated on use or when a newer token is issued. On reset: revoke all refresh families, send "password changed" email, apply password policy.
- **Lockout (FR-AUTH-7):** per account+IP: after 5 consecutive failures, delay progressively (1, 2, 5, 15 min); counters reset on success. Plus IP-level rate limit (Section 21). Lockout must not become an account-denial vector for admins: admin lockouts additionally alert via audit log.
- **Password hashing (SEC-PW):** Argon2id (e.g., memory ≥ 19 MiB, iterations ≥ 2, parallelism 1 — tuned so a hash takes ~100–300 ms on production hardware; parameters in config, documented; rehash on login when parameters change). bcrypt (cost ≥ 12) is the documented fallback only if Argon2 native build is unavailable on the host.
- **Email verification (FR-AUTH-6):** OPTIONAL flag `REQUIRE_EMAIL_VERIFICATION`; when enabled, unverified users can log in but cannot trade.
- **Admin re-authentication:** sensitive admin actions (promote/demote, disable stock with open orders, change system settings) require password re-entry within last 5 minutes (OPTIONAL-recommended; MFA TOTP listed in Future Enhancements).

### 10.2 Stock Market Module
- **Provider abstraction (FR-MKT-1):** interface `MarketDataProvider { getQuote(symbol), getQuotes(symbols[]), getHistory(symbol, range, interval), getCompanyProfile(symbol), getMarketStatus(), search(query) }`. Implementations: `MockProvider` (deterministic seeded random walk, flagged `SIMULATED`), `<RealProvider>Adapter` (flagged `LIVE-DELAYED` with provider's delay documented). Business logic depends only on the interface; provider selected by `MARKET_PROVIDER` env.
- **Resilience (FR-MKT-2):** per-provider rate-limit budget (token bucket sized from provider's documented limit), request batching, in-memory (or Redis) cache TTLs: quotes 5–15 s, history 5 min (intraday)/1 h (daily+), profile 24 h. Timeout 5 s, 2 retries with exponential backoff + jitter, circuit breaker (open after 5 failures/30 s, half-open probe after 30 s).
- **Staleness (FR-MKT-3):** quote carries `asOf`, `source`, `isStale` (`now - asOf > STALE_QUOTE_SECONDS`, default 60 s during market hours). **Rule TR-STALE: market orders are rejected (`PRICE_UNAVAILABLE`) when the quote is stale or missing; limit orders may be accepted but will not execute on stale prices.**
- **Missing data:** UI shows "—" and reason tooltip; never zero or invented values. Cached last-known value may be shown only with STALE badge.
- **Endpoints data:** list (paginated 20/50/100), search (debounced, 2–50 chars, sanitized), details (price, change, % change, day range, volume, market cap if available, company profile), history ranges `1D, 1W, 1M, 3M, 1Y, 5Y`, trending (by simulated/real volume or watchlist adds, documented), gainers/losers (top 10 by % change among tradable stocks), market overview (indices if provider supports; else top movers + market status).
- **Stock catalog:** `stocks` collection is the source for tradable symbols; admin can set `isTradable=false`. Provider outage does not remove stocks.

### 10.3 Watchlist
- Max 100 symbols per user; unique `(userId, symbol)`; add is idempotent (second add returns 200 with existing entry, no duplicate); remove idempotent; list returns live quotes with source badge; real-time updates via user's subscribed rooms.

### 10.4 Trading
See Section 20 (authoritative rules).

### 10.5 Portfolio
All values computed **server-side** from ledger/holdings and cached quotes; client displays only. See 20.9 for formulas.

### 10.6 Admin
- Dashboard cards: total users, active, suspended, new users (7d), total/executed/pending(open)/cancelled/rejected orders, orders in last 24h, top traded symbols, provider status.
- User management: search, filter by status/role, view profile (no secrets), suspend/reactivate (reason required), force logout, view that user's orders/portfolio (read-only, audited), reset virtual balance (OPTIONAL; creates ledger `ADMIN_ADJUSTMENT` entry with reason, never silent edit).
- Stock management: create/update (name, sector, exchange, `isTradable`, `isActive`), disable trading → new orders rejected `SYMBOL_NOT_TRADABLE`; existing OPEN orders for the symbol are cancelled by a job with notification (documented rule).
- Order monitoring: filterable table; flags (SEC-SUSP): >30 orders/min by one user, >20 rejected orders in 10 min, order notional > configurable threshold, rapid buy/sell churn on same symbol (>10 round trips/hour). Flags are advisory; they create `AuditLog` entries of type `SUSPICIOUS_ACTIVITY` — no automated suspension in MVP.
- Audit logs: append-only, filter by actor/action/date/target, export CSV (OPTIONAL).
- System settings: starting balance, commission, order expiry days, stale-quote seconds, market-hours override, registration enabled. Each change audited with old/new values.

### 10.6.1 Real-time (Socket.IO)
- Auth: handshake `auth.token` (access token) verified server-side; reconnect uses a refreshed token; sockets disconnected when token expires or user suspended.
- Rooms: `user:{userId}` (auto-joined, server-decided from token), `stock:{SYMBOL}` (client may subscribe, max 50 symbols/socket, symbol validated against catalog). Clients cannot join another user's room.
- Events (server→client): `quote:update`, `order:update`, `portfolio:update`, `market:status`, `system:notice`. Payloads contain no secrets and are rate-limited (coalesce quote updates to ≤ 1/sec per symbol).
- Per-socket event rate limiting (e.g., 20 client events / 10 s), payload size limit 10 KB, Socket.IO CORS identical to the API allow-list.

---

## 11. User Stories

| ID | Story | Priority |
|---|---|---|
| US-1 | As a visitor I can register so I get a virtual account. | M |
| US-2 | As a user I can log in/out securely and stay signed in across refresh. | M |
| US-3 | As a user I can reset a forgotten password. | M |
| US-4 | As a user I can search/filter stocks by symbol, name, sector. | M |
| US-5 | As a user I can see price, % change and a chart (1D…5Y) for a stock. | M |
| US-6 | As a user I can add/remove stocks on my watchlist and see live prices. | M |
| US-7 | As a user I can place a market buy/sell order and see the result immediately. | M |
| US-8 | As a user I can place a limit order that executes later when price conditions are met. | M |
| US-9 | As a user I can cancel my open order and get reserved funds/shares released. | M |
| US-10 | As a user I can view holdings, average cost, unrealized P/L, daily P/L, allocation. | M |
| US-11 | As a user I can view orders and an immutable transaction history. | M |
| US-12 | As a user I can update my profile and change my password. | M |
| US-13 | As an admin I can see platform statistics. | M |
| US-14 | As an admin I can suspend/reactivate users with a reason. | M |
| US-15 | As an admin I can disable trading for a stock. | M |
| US-16 | As an admin I can review audit logs and suspicious activity flags. | M |
| US-17 | As a user I get real-time notifications when my limit order executes. | M (toast) / O (persistent notifications) |

## 12. Acceptance Criteria (representative, Gherkin-style; every FR has a matching test case)

- **AC-AUTH-1:** Given a registered user, when they log in with a wrong password 5 times, then the 6th attempt returns 429 with `Retry-After` even with the correct password, and an audit event `LOGIN_LOCKED` exists.
- **AC-AUTH-2:** Given a rotated refresh token, when it is presented again, then the response is 401, all tokens in that family are revoked, and `TOKEN_REUSE_DETECTED` is logged.
- **AC-AZ-1:** Given user A and an order belonging to user B, when A requests `GET /api/v1/orders/{B_orderId}`, then the response is 404 and no data about B is leaked.
- **AC-AZ-2:** Given a USER token, when calling any `/api/v1/admin/*` endpoint, then 403 is returned and `ACCESS_DENIED` is logged.
- **AC-AZ-3:** Given a registration body containing `"role":"ADMIN"`, then validation fails with 400 (unknown key) and no user is created.
- **AC-TRD-1:** Given cash 1,000.00 and price 10.00, when buying 100 shares at market with 0 commission, then the order is EXECUTED, cash = 0.00, holding = 100 @ avg 10.0000, and ledger contains one `BUY` entry with `balanceAfter = 0.00`.
- **AC-TRD-2:** Given cash 999.99, buy of 100 @ 10.00 → REJECTED `INSUFFICIENT_FUNDS`; no ledger entry other than an order-rejected audit record; cash unchanged.
- **AC-TRD-3:** Given holding 5 shares, sell 6 → REJECTED `INSUFFICIENT_SHARES`.
- **AC-TRD-4:** Given two simultaneous buy requests each affordable alone but not together, exactly one is EXECUTED/accepted and one REJECTED; cash never negative.
- **AC-TRD-5:** Given the same `Idempotency-Key` sent twice, one order exists and both responses return the same order.
- **AC-TRD-6:** Given a BUY LIMIT at 95.00 while price is 100.00, order is OPEN with 95.00×qty reserved; when price becomes ≤ 95.00, it executes once at the then-current market price (≤ 95.00) and reservation surplus is released.
- **AC-MKT-1:** Given the provider returns 429/5xx, then cached data (if any) is returned flagged STALE, the API returns 200 with `source` and `isStale:true`; with no cache returns 503 `PROVIDER_UNAVAILABLE`.
- **AC-PF-1:** Portfolio total value = cash + Σ(qty × last price) with decimal-exact results matching a reference calculation fixture.
- **AC-SEC-1:** Responses never include `passwordHash`, token hashes, or stack traces (verified by test that deep-scans response bodies).
- **AC-SEC-2:** Request with `{"email":{"$ne":null},"password":{"$ne":null}}` to login returns 400 and performs no DB query.
- **AC-UI-1:** All forms show inline validation messages, are keyboard operable, and trading confirmation dialog traps focus.

---

## 13. User Workflows

**W1 Registration/Onboarding:** Landing → Register → (verify email if enabled) → Login → Dashboard with starting cash and "Paper trading" banner.
**W2 Place market order:** Stock detail → Trade panel → select Buy/Sell, quantity → server-provided estimate (price, notional, fees) → confirmation dialog (shows data source + staleness) → submit with `Idempotency-Key` → result toast → portfolio and orders update via socket.
**W3 Limit order lifecycle:** Submit → OPEN (reservation) → price condition met → execution job → EXECUTED (ledger entries, notification) | cancelled by user | EXPIRED at expiry (reservation released).
**W4 Password reset:** Forgot → generic confirmation → email link → reset form → all sessions revoked → login.
**W5 Admin suspend:** Admin → Users → select → Suspend with reason → sessions revoked, open orders cancelled (reservations released), audit entry.
**W6 Token refresh:** API 401 (expired) → client calls `/auth/refresh` once (single-flight) → retry; on failure → redirect to login.

---

## 14. System Architecture

```
 Browser (React SPA, Vercel)
   │  HTTPS (REST, cookie for refresh only)         │ WSS (Socket.IO)
   ▼                                                ▼
 Express API (Render/Railway) ──── Socket.IO server (same process, room-based)
   │ middlewares: requestId → helmet → cors → rateLimit → bodyLimit → authenticate → authorize → validate
   ├─ controllers → services (business logic) → repositories → Mongoose models → MongoDB Atlas (replica set)
   ├─ MarketDataService → Provider interface → [MockProvider | RealProviderAdapter] (+cache, circuit breaker)
   ├─ Jobs (node-cron/BullMQ-optional): limitOrderMatcher, orderExpirer, quoteRefresher, tokenCleanup, reconciliation
   └─ Observability: pino logs, Sentry, /health, /ready
```

Key decisions (ADRs required): modular monolith; money as Decimal128 + decimal.js; MongoDB transactions; refresh-token rotation with reuse detection; provider abstraction; single-process jobs with DB-level claiming (so multi-instance is safe).

**Multi-instance safety:** no in-memory state that affects correctness. Rate-limit store and Socket.IO adapter move to Redis if >1 instance (OPTIONAL for MVP, mandatory before horizontal scaling).

## 15. Technology Stack

| Layer | Choice |
|---|---|
| Frontend | React 18+, Vite, JavaScript (ES2022+, `.jsx`/`.js`), Tailwind CSS, React Router, **Redux Toolkit + RTK Query** (decision), Axios (with interceptors for refresh) — *RTK Query replaces ad-hoc fetching; Axios retained as the transport via base query*, Lightweight Charts (candles/price) + Recharts (allocation donut), React Hook Form + Zod, socket.io-client |
| Backend | Node.js LTS, Express, JavaScript (ES2022+ ESM, `"type": "module"`, `.js`), Mongoose, Zod (validation), jsonwebtoken or jose, argon2, helmet, cors, express-rate-limit (+rate-limit-redis optional), cookie-parser, pino, decimal.js, socket.io, swagger-ui-express + `@asteasolutions/zod-to-openapi` |
| DB | MongoDB 7+ (Atlas), replica set |
| Test | Jest (ESM via `--experimental-vm-modules` / Babel), Supertest, mongodb-memory-server (**replica-set mode**) or Dockerized Mongo, React Testing Library (`jest-environment-jsdom` + Babel), user-event, MSW (mock provider/HTTP), Playwright (OPTIONAL e2e) |
| Quality | ESLint (+ security plugin), Prettier, Husky, lint-staged, commitlint (OPTIONAL), Gitleaks, `npm audit`/OSV-Scanner, Dependabot/Renovate |
| DevOps | GitHub Actions, Docker (OPTIONAL), Vercel, Render/Railway, Atlas |

Dependency policy: pin via lockfile; `npm ci` only; remove unused packages (`depcheck` in CI); no unmaintained packages for security-sensitive functions.

## 16. Folder Structure

```
tradex/
  PRD.md  README.md  SECURITY.md  CONTRIBUTING.md  LICENSE
  .gitignore  .gitleaks.toml  .editorconfig  docker-compose.yml (optional)
  .github/ workflows/ (ci.yml, security.yml, deploy.yml)  dependabot.yml
  docs/ adr/  api/  runbooks/ (secret-rotation.md, restore-db.md, incident-response.md)
  packages/shared/            # shared Zod schemas & types (optional workspace)
  server/
    .env.example
    src/
      config/ (env.js [validated at startup], db.js, cors.js, logger.js, swagger.js)
      constants/ (roles, orderStatus, errorCodes)
      models/  repositories/  services/  controllers/  routes/ (v1/)
      middlewares/ (requestId, authenticate, authorize, validate, rateLimiters, csrf, errorHandler, notFound)
      validators/  utils/ (money.js, crypto.js, pagination.js, apiResponse.js)
      jobs/  sockets/  providers/ (market/)
      app.js  server.js
    tests/ unit/  integration/  security/  e2e/  fixtures/  setup/
  client/
    .env.example   # only VITE_API_URL, VITE_WS_URL, VITE_APP_ENV — never secrets
    src/ app/ components/ features/ (auth, market, trade, portfolio, watchlist, orders, admin) hooks/ pages/ routes/ lib/ styles/ tests/
```

---

## 17. Database Schema Design

**Conventions:** `_id` ObjectId; timestamps `createdAt/updatedAt` (UTC); money = **Decimal128**, scale 2 for cash, scale 4 for prices/avg cost; quantity = Int64/Number integer ≥ 1 (whole shares); Mongoose `strict: true`, `toJSON` transform strips `__v` and sensitive fields; MongoDB `$jsonSchema` validators applied on money/enum fields as defence-in-depth; all queries use typed filters (never pass raw request objects).

### 17.1 `users`
| Field | Type | Req | Rules |
|---|---|---|---|
| email | String | ✔ | lower-case, trimmed, regex+length ≤ 254; **unique** |
| username | String | ✔ | 3–30, `^[a-zA-Z0-9_]+$`; unique (collation strength 2) |
| displayName | String | ✔ | 1–60, stripped of control chars |
| passwordHash | String | ✔ | Argon2id encoded; `select:false` |
| role | Enum `USER|ADMIN` | ✔ | default USER; never settable via public API |
| status | Enum `ACTIVE|SUSPENDED|DEACTIVATED` | ✔ | default ACTIVE |
| suspendedReason / suspendedAt / suspendedBy | String/Date/ObjectId | – | admin only |
| emailVerifiedAt | Date | – | |
| failedLoginCount, lockUntil, lastFailedLoginAt | Number/Date | – | `select:false` |
| passwordChangedAt | Date | – | tokens issued before this are invalid |
| tokenVersion | Number | ✔ | default 0; increment to invalidate access tokens (OPTIONAL if using short TTL + status check) |
| lastLoginAt | Date | – | |
Indexes: `{email:1}` unique; `{username:1}` unique; `{status:1,createdAt:-1}`; `{role:1}`.

### 17.2 `stocks`
symbol (String, req, upper-case `^[A-Z.\-]{1,10}$`, **unique**), name, exchange, sector, industry, currency (default USD), isActive (Bool), isTradable (Bool), providerSymbol, logoUrl (validated https URL, **never rendered via unsafe HTML**), lastQuote subdocument `{price: Decimal128, change, changePercent, previousClose, volume, marketCap, asOf, source}` (cache only; source of truth is provider/cache), updatedBy.
Indexes: `{symbol:1}` unique; text index on `{symbol,name}` (or Atlas Search OPTIONAL); `{sector:1,isActive:1}`; `{"lastQuote.changePercent":-1}`.

### 17.3 `portfolios` (one per user)
userId (ObjectId→users, **unique**), cash (Decimal128, ≥0), reservedCash (Decimal128, ≥0, ≤ cash), startingCash, realizedPnl (Decimal128), version (Number, optimistic concurrency).
Invariant: `availableCash = cash - reservedCash ≥ 0`.
Index: `{userId:1}` unique.

### 17.4 `holdings`
userId, symbol, quantity (int ≥0), lockedQuantity (int ≥0, ≤ quantity; reserved by open sell orders), avgCost (Decimal128, scale 4), totalCost (Decimal128), updatedAt.
Unique `{userId:1, symbol:1}`. Rows with quantity 0 are deleted (or kept with flag—decision: deleted, history lives in ledger/trades).

### 17.5 `orders`
| Field | Notes |
|---|---|
| userId | owner (from auth context only) |
| symbol | must exist in `stocks` |
| side `BUY|SELL`, type `MARKET|LIMIT` | |
| quantity (int 1…1,000,000), filledQuantity (int) | |
| limitPrice | Decimal128 > 0, required iff LIMIT, ≤ 4 decimals |
| timeInForce `DAY|GTC` | default DAY for limit |
| status | `PENDING|OPEN|EXECUTED|PARTIALLY_FILLED|CANCELLED|REJECTED|EXPIRED` |
| rejectReason (enum code), reservedAmount (Decimal128), commission |
| avgFillPrice, executedAt, cancelledAt, expiresAt |
| idempotencyKey (String 8–64) | unique `{userId, idempotencyKey}` sparse |
| executionLock `{by, at}` | claim for matcher (TTL-style stale lock recovery after 60 s) |
| priceSnapshot `{price, asOf, source}` | at placement and execution (auditability) |
Indexes: `{userId:1, createdAt:-1}`; `{userId:1, status:1}`; `{status:1, symbol:1, type:1}` (matcher); `{status:1, expiresAt:1}` (expirer); unique `{userId:1, idempotencyKey:1}` partial.

### 17.6 `trades` (immutable; one per execution/fill)
orderId, userId, symbol, side, quantity, price (Decimal128 4dp), notional, commission, realizedPnl (for sells), executedAt, priceSource, executionId (unique). Indexes: `{userId:1, executedAt:-1}`; `{orderId:1}`; unique `{executionId:1}`. **Immutability:** repository exposes only `create`/reads; Mongoose hooks throw on update/delete; production DB role for the app has no `update/remove` privileges on `trades` and `transactions` (OPTIONAL via custom role; documented limitation if Atlas tier prevents).

### 17.7 `transactions` (immutable cash ledger, double-entry-lite)
userId, type (`INITIAL_CREDIT|BUY|SELL|FEE|ADMIN_ADJUSTMENT|RESERVE|RELEASE`), amount (signed Decimal128), balanceAfter, reservedAfter, refType/refId (order/trade), description, createdAt, sequence (per-user monotonically increasing Number; unique `{userId, sequence}`).
Reconciliation job (daily + on-demand): `portfolios.cash == Σ ledger cash movements`; any mismatch raises alert and audit entry.

### 17.8 `watchlists`
userId, symbol, addedAt; unique `{userId:1, symbol:1}`; cap enforced in service (100). (Entry-per-document to avoid unbounded arrays.)

### 17.9 `refreshtokens`
userId, familyId, tokenHash (SHA-256, unique), createdAt, expiresAt (TTL index), rotatedAt, revokedAt, replacedByHash, userAgent (truncated), ipHash (HMAC of IP with secret; avoid raw IP storage — decision for privacy). Indexes: `{tokenHash:1}` unique; `{userId:1, familyId:1}`; TTL on `expiresAt`.

### 17.10 `passwordresets` / `emailverifications`
userId, tokenHash (unique), expiresAt (TTL), usedAt, createdAt.

### 17.11 `auditlogs` (append-only)
actorId (nullable), actorRole, action (enum: LOGIN_SUCCESS, LOGIN_FAILED, LOGIN_LOCKED, LOGOUT, TOKEN_REUSE_DETECTED, PASSWORD_RESET, USER_SUSPENDED, USER_REACTIVATED, ROLE_CHANGED, STOCK_UPDATED, SETTINGS_CHANGED, ACCESS_DENIED, SUSPICIOUS_ACTIVITY, ADMIN_VIEW_USER_DATA, BALANCE_ADJUSTED, …), targetType, targetId, metadata (sanitized object; **never secrets/passwords/tokens**), requestId, ipHash, userAgent, createdAt. Indexes: `{createdAt:-1}`, `{actorId:1, createdAt:-1}`, `{action:1, createdAt:-1}`. Retention: ≥ 90 days (configurable).

### 17.12 `notifications` (OPTIONAL)
userId, type, title, body (plain text), readAt, createdAt; index `{userId:1, readAt:1, createdAt:-1}`; TTL 90 days.

### 17.13 `settings` (singleton)
key (unique), value, updatedBy, updatedAt (see Admin settings list).

**Money rules (TR-MONEY):** all arithmetic uses `decimal.js` (precision 28, rounding `ROUND_HALF_EVEN`); cash rounded to 2 dp at ledger boundary, prices to 4 dp; values serialized to API as **strings** (e.g., `"1234.56"`); JSON numbers never used for money; all money math lives inside `utils/money.js` (enforced by review/lint/tests); Mongoose getters convert Decimal128→string.

---

## 18. API Endpoint Specifications

**Base:** `/api/v1`. **Response envelope:**
```json
{ "success": true, "data": {}, "meta": {"page":1,"limit":20,"total":0}, "requestId":"..." }
{ "success": false, "error": {"code":"VALIDATION_ERROR","message":"...","details":[{"field":"quantity","message":"..."}]}, "requestId":"..." }
```
Pagination: `page` (≥1), `limit` (1–100, default 20), `sort` (allow-listed fields, `-field` for desc). Timestamps ISO-8601 UTC. Full OpenAPI 3.1 is generated from the Zod schemas and served at `/api/docs` (**disabled or auth-protected in production**; decision: protected by admin auth or basic auth via env). For *every* endpoint the OpenAPI doc must contain method, URL, description, auth, role, request body, query, success/error responses and validation rules — the table below is the minimum contract.

### 18.1 Auth
| Method & URL | Auth | Role | Body / Query | Success | Errors |
|---|---|---|---|---|---|
| POST `/auth/register` | none | – | `{email, username, displayName, password}` | 201 `{user}` (no tokens unless verification disabled → also logs in: 201 + access token) | 400, 409* (generic if verification on), 429 |
| POST `/auth/login` | none | – | `{email, password}` | 200 `{accessToken, expiresIn, user}` + refresh cookie | 400, 401, 423/429 |
| POST `/auth/refresh` | refresh cookie + CSRF | – | – | 200 `{accessToken, expiresIn}` + rotated cookie | 401, 403(CSRF) |
| POST `/auth/logout` | refresh cookie + CSRF | – | – | 204 | – |
| POST `/auth/logout-all` | access | any | – | 204 | 401 |
| POST `/auth/forgot-password` | none | – | `{email}` | 202 generic | 400, 429 |
| POST `/auth/reset-password` | none | – | `{token, password}` | 200 | 400, 410 |
| POST `/auth/verify-email` | none | – | `{token}` | 200 | 400, 410 |
| POST `/auth/change-password` | access | any | `{currentPassword, newPassword}` | 200 (revokes other sessions) | 400, 401 |
| GET `/auth/sessions` (O) / DELETE `/auth/sessions/:id` (O) | access | any | – | 200/204 | 404 |

### 18.2 Users (self)
GET `/users/me`; PATCH `/users/me` (`displayName`, preferences only; `.strict()`); DELETE `/users/me` (O; requires password).

### 18.3 Market
GET `/stocks` (`q, sector, sort, page, limit`) · GET `/stocks/:symbol` · GET `/stocks/:symbol/history` (`range=1D|1W|1M|3M|1Y|5Y`) · GET `/stocks/:symbol/profile` · GET `/market/overview` · GET `/market/trending` · GET `/market/movers` (`type=gainers|losers`) · GET `/market/status`. All: access token, USER/ADMIN. `:symbol` validated `^[A-Za-z.\-]{1,10}$`; `q` 1–50 chars, sanitized, regex-escaped (never passed as regex/operator object).

### 18.4 Watchlist
GET `/watchlist` · POST `/watchlist` `{symbol}` · DELETE `/watchlist/:symbol`. Owner derived from token.

### 18.5 Orders
| Method & URL | Description | Notes |
|---|---|---|
| POST `/orders` | Place order. Headers: `Idempotency-Key` (required). Body `{symbol, side, type, quantity, limitPrice?, timeInForce?}` | 201 order; 400 validation; 409 duplicate with different payload; 422 business rejection (`INSUFFICIENT_FUNDS`, `INSUFFICIENT_SHARES`, `MARKET_CLOSED`, `PRICE_UNAVAILABLE`, `SYMBOL_NOT_TRADABLE`, `ACCOUNT_NOT_ACTIVE`); 429 |
| GET `/orders` | Own orders; filters `status, symbol, side, from, to` | paginated |
| GET `/orders/:id` | Own order | 404 if not owner |
| DELETE `/orders/:id` | Cancel own PENDING/OPEN order | 409 if not cancellable (EXECUTED etc.) |
| POST `/orders/estimate` | Pre-trade estimate (price, notional, fee, availability) | no side effects |

### 18.6 Portfolio & ledger
GET `/portfolio/summary` · GET `/portfolio/holdings` · GET `/portfolio/allocation` · GET `/portfolio/performance?range=` (O) · GET `/transactions` (paginated, own) · GET `/trades` (own).

### 18.7 Admin (ADMIN only, all audited on mutation)
GET `/admin/stats` · GET `/admin/users` · GET `/admin/users/:id` · PATCH `/admin/users/:id/status` `{status, reason}` · PATCH `/admin/users/:id/role` `{role}` (re-auth) · POST `/admin/users/:id/revoke-sessions` · GET `/admin/users/:id/portfolio` & `/orders` (read-only, audited) · GET/POST/PATCH `/admin/stocks` · PATCH `/admin/stocks/:symbol/trading` `{isTradable, reason}` · GET `/admin/orders` · GET `/admin/audit-logs` · GET `/admin/suspicious` · GET/PATCH `/admin/settings`.

### 18.8 System
GET `/health` (liveness, no dependency detail) · GET `/ready` (DB + provider status; may be restricted/limited detail in production).

**HTTP method restrictions:** only declared methods per route; others → 405 with `Allow` header; `TRACE/CONNECT` rejected globally; CORS preflight limited to needed methods/headers.

---

## 19. Authentication and Authorization (implementation contract)

1. `authenticate`: read `Authorization: Bearer`; verify signature with explicit algorithm allow-list, `iss`, `aud`, `exp` (clock tolerance ≤ 5 s); reject `alg:none`; load user (`status === ACTIVE`, `passwordChangedAt <= iat`); set `req.auth = {userId, role, jti}`. Errors: 401 generic `UNAUTHENTICATED`.
2. `authorize(...roles)`: compares `req.auth.role` (from DB-verified user) to allow-list; deny by default; logs `ACCESS_DENIED`.
3. `requireOwnership` is **not** a substitute for scoped queries; repositories take `userId` as a required parameter.
4. Access token TTL 15 min; refresh TTL 7 d; secrets ≥ 32 bytes random; separate secrets for access JWT, CSRF, HMAC (IP hashing), reset tokens (if signed). Secret rotation supported via key ID (`kid`) with a previous-key grace window (OPTIONAL but documented in runbook).
5. Frontend: access token held **in memory only** (never `localStorage`/`sessionStorage`); silent refresh on app load via cookie; route guards are UX only — backend remains authority.
6. Socket auth: same verification; revalidate on reconnect; server disconnects suspended users.

---

## 20. Trading Engine Business Rules (authoritative)

### 20.1 Definitions
- **Price used for execution** = latest valid server-side quote `P` (not fresh if `now - asOf > STALE_QUOTE_SECONDS`). Client-supplied prices are ignored (only `limitPrice` is accepted for limit orders).
- **Notional** = `qty × price`. **Commission** = `settings.commission` (flat or bps; default 0).
- **Available cash** = `cash − reservedCash`. **Available shares** = `quantity − lockedQuantity`.

### 20.2 Validation (before any state change) — reject codes in parentheses
1. Authenticated, `status=ACTIVE`, email verified if required (`ACCOUNT_NOT_ACTIVE`).
2. Schema: symbol exists; side/type enums; `quantity` integer 1…1,000,000; limit order has `limitPrice` > 0 with ≤ 4 dp and within ±50% of last price (fat-finger check, configurable) (`INVALID_LIMIT_PRICE`); market order has no limitPrice.
3. Symbol `isActive && isTradable` (`SYMBOL_NOT_TRADABLE`).
4. Market open for MARKET orders (`MARKET_CLOSED`); LIMIT orders accepted outside hours and become OPEN (DAY orders placed after close expire at the end of the next session — rule documented).
5. Price available/fresh for MARKET (`PRICE_UNAVAILABLE`).
6. Funds/shares sufficiency evaluated **inside the transaction** (20.4), never from a prior read.
7. Max open orders per user: 50 (`TOO_MANY_OPEN_ORDERS`). Max order notional: configurable (default 1,000,000).

### 20.3 Order state machine
```
 (placed) → PENDING ──validation fail──────────────► REJECTED
              │ market & valid ─────────────────────► EXECUTED
              │ limit & valid ──► OPEN ─ price condition ─► EXECUTED
              │                    ├─ user cancel ──► CANCELLED
              │                    ├─ expiry ───────► EXPIRED
              │                    └─ symbol disabled/account suspended ─► CANCELLED
```
`PARTIALLY_FILLED` is **reserved in the enum, not produced in MVP (OPTIONAL)**; if later enabled, fills occur in lots ≤ configured `maxFillPerTick` and remaining quantity stays OPEN. Terminal states (EXECUTED, CANCELLED, REJECTED, EXPIRED) are immutable; any transition attempt from a terminal state fails (`INVALID_STATE_TRANSITION`) and is tested.

### 20.4 Atomicity and concurrency (TR-ATOM)
Each state-changing operation runs in one MongoDB transaction (`withTransaction`, with retry on `TransientTransactionError`/`UnknownTransactionCommitResult`, max 3 attempts):
- **Market BUY:** (1) conditional update `portfolios.updateOne({userId, $expr:{$gte:[{$subtract:["$cash","$reservedCash"]}, total]}}, {$inc:{cash:-total}, $inc version})` — matched count 0 → `INSUFFICIENT_FUNDS`; (2) upsert holding with new weighted-average cost; (3) insert trade; (4) insert ledger entry; (5) mark order EXECUTED.
- **Market SELL:** conditional `holdings.updateOne({userId,symbol,$expr:{$gte:[{$subtract:["$quantity","$lockedQuantity"]}, qty]}}, {$inc:{quantity:-qty}})`; credit cash; compute realized P/L = `(price − avgCost) × qty − commission`; delete holding if quantity hits 0; insert trade + ledger; mark EXECUTED.
- **Limit BUY placement:** reserve `limitPrice × qty + commission` (`reservedCash += …`, ledger `RESERVE`), order OPEN. **Limit SELL placement:** `lockedQuantity += qty`.
- **Cancel/expire:** conditional transition `status ∈ {PENDING, OPEN} → CANCELLED|EXPIRED` via `findOneAndUpdate` (so only one actor wins); release reservation in the same transaction (`RELEASE` ledger entry).
- **Execution claim:** matcher claims with `findOneAndUpdate({status:"OPEN", executionLock: null|stale}, {executionLock})` then executes in a transaction whose first step re-checks `status==="OPEN"`; the status transition `OPEN→EXECUTED` is conditional, guaranteeing **exactly-once** execution even with multiple workers or retries.
- **Idempotency:** unique `{userId, idempotencyKey}`; same key + same payload hash → return stored result; same key + different payload → 409 `IDEMPOTENCY_KEY_REUSED`.
- Executions have unique `executionId`; trades and ledger writes are keyed so a retried transaction cannot double-insert.

### 20.5 Execution price rules (TR-EXEC)
- **MARKET:** fills fully at the latest fresh quote `P` (no slippage in MVP; optional configurable slippage in bps for realism — OPTIONAL, default 0).
- **BUY LIMIT** executes when `P ≤ limitPrice`; **SELL LIMIT** executes when `P ≥ limitPrice`. Fill price is `P` at the evaluation tick (price improvement allowed; never worse than the limit). Surplus reservation `(limitPrice − P) × qty` is released in the execution transaction.
- Evaluation: matcher runs every `MATCHER_INTERVAL_SECONDS` (default 5) and on each quote update for symbols with OPEN orders; orders are processed per symbol in `createdAt` ascending order (time priority), with deterministic tie-break by `_id`.
- Stale or missing price → no execution (order stays OPEN).
- The platform does **not** simulate order books, queue position, or volume constraints; this is documented in the UI ("simulated fills at last available price").

### 20.6 Expiry (TR-EXP)
`DAY` limit orders expire at end of the trading session (provider market status or simulated schedule); `GTC` expire after `ORDER_MAX_GTC_DAYS` (default 30). Expirer job runs every minute; each expiry is an atomic transition that releases reservations and emits `order:update`.

### 20.7 Short selling / margin
Not supported: BUY requires full cash; SELL requires owned shares. Negative balances/positions are impossible by the conditional updates and enforced by `$jsonSchema` (`cash ≥ 0`, `quantity ≥ 0`).

### 20.8 Auditability
Every order, rejection (with reason code), execution, cancellation and expiry produces: order status change with timestamp, a `priceSnapshot`, and (if cash moved) an immutable ledger entry. Admin adjustments require `reason`. Ledger entries have per-user monotonic `sequence` to detect gaps.

### 20.9 Portfolio formulas (all Decimal)
- `marketValue(h) = h.quantity × lastPrice` (lastPrice must be fresh, otherwise value flagged `stale`; fall back to last known price with flag).
- `invested = Σ h.totalCost`; `unrealizedPnl = marketValue − totalCost`; `unrealizedPct = unrealizedPnl / totalCost` (0 if totalCost = 0).
- `totalValue = cash + Σ marketValue` (reserved cash is still part of cash).
- `totalPnl = totalValue − startingCash` (+ adjustments tracked separately so admin credits do not appear as profit: `totalPnl = totalValue − (startingCash + netAdjustments)`).
- `dailyPnl = Σ h.quantity × (lastPrice − previousClose)` for positions held at prior close, plus trades today: `Σ (lastPrice − fillPrice) × qty` for shares bought today, minus the same for sells today at their fill vs. previousClose (documented; fixture-tested). If `previousClose` is unavailable, return `null` + reason.
- `avgCost` on BUY: `(oldTotalCost + notional + commission) / newQty` (commission capitalized into cost basis, decision recorded); on SELL: avgCost unchanged, `totalCost -= avgCost × sellQty`.
- Cost method: **average cost** (FIFO tax lots OPTIONAL).
- Allocation: per-holding `marketValue / totalValue` plus cash slice; sums to 100% ± rounding (largest-remainder rounding to 2 dp).

### 20.10 Realistic scenarios (become test fixtures)
1. Buy 10 AAPL @ 190.1234 market → cash −1,901.23 (rounded at ledger boundary per rule: notional rounded half-even to 2 dp), avgCost 190.1234.
2. Buy 10 more @ 200.0000 → avgCost 195.0617; sell 5 @ 210.0000 → realized P/L = (210 − 195.0617)×5 = 74.6915 → ledger rounds 74.69.
3. BUY LIMIT 100 @ 95.00 while P=100 → OPEN, reserve 9,500.00; P→94.20 → executes @ 94.20, cost 9,420.00, release 80.00.
4. Two concurrent SELL 8 of a 10-share holding → one EXECUTED, one REJECTED `INSUFFICIENT_SHARES`.
5. Suspend user with OPEN orders → orders CANCELLED, reservations released, user sockets disconnected.
6. Price feed goes stale during an OPEN limit order that would execute → no execution until a fresh quote arrives.

---

## 21. Security Architecture

### 21.1 Controls matrix
| Area | Requirement | Verified by |
|---|---|---|
| **A. Secrets** | All secrets in env vars/host secret store; `.env` gitignored; `.env.example` placeholders only; env validated by Zod at boot, **process exits** on missing/invalid/weak secrets (min length 32, no default/placeholder values in production); no secret logged (pino `redact` list: `authorization`, `cookie`, `password`, `token`, `*.passwordHash`); **no secret ever uses `VITE_` prefix**; client env contains only public URLs; frontend build is scanned for secret patterns | SEC-T1 env tests; CI Gitleaks; build-artifact grep test |
| **B. Auth** | Section 10.1/19 | auth tests |
| **C. Authz** | Section 7 | authz tests incl. route-enumeration test |
| **D. API** | Helmet (HSTS, noSniff, frameguard deny/CSP `frame-ancestors 'none'`, referrer-policy, COOP/CORP as applicable); `x-powered-by` disabled; **CORS strict allow-list** from `CORS_ORIGINS` env (exact origins, credentials only for allow-listed origins, no `*` with credentials, no reflecting arbitrary Origin); body limit 10 KB JSON default (larger only where justified); `express.json({strict:true})`; URL-encoded disabled unless needed; param/array pollution protection (`hpp`-style); 404/405/500 handlers return generic messages; `NODE_ENV=production` disables stack traces, Swagger (or protects it), verbose logs, and any debug flags; `trust proxy` configured exactly for the host's proxy hop count (needed for correct IP rate limiting) | header & CORS tests |
| **Rate limits** | Global 300 req/15 min/IP; `/auth/login` 10/15 min/IP **and** per-account lockout; `/auth/register` 5/hour/IP; `/auth/forgot-password` 5/hour/IP **and** 3/hour/email; `/auth/refresh` 60/15 min; `POST /orders` 30/min/user; search 60/min/user; admin routes 120/min/user; Socket events per 10.6.1. Responses `429` with `Retry-After`, standard `RateLimit-*` headers. Redis store before multi-instance deploy | rate-limit tests |
| **E. Input** | Zod `.strict()` validation on body/query/params on every route; type-coerce explicitly; **reject any object where a string is expected** and strip/deny keys beginning with `$` or containing `.` (NoSQL-injection defence — implemented by schema typing, not only by a sanitizer); Mongoose `sanitizeFilter: true`; regex inputs escaped; output encoded by React (no `dangerouslySetInnerHTML`; if ever needed, sanitize with DOMPurify, ESLint rule `react/no-danger` = error); user text fields stored plain and length-limited; CSV exports neutralize formula injection (`=,+,-,@` prefix) | injection/XSS tests |
| **F. Database** | Atlas: dedicated app user with least privilege (readWrite on app DB only; no admin roles), IP access list/VPC peering where available (no `0.0.0.0/0` in production — if the host has no static egress, document the accepted risk and compensating controls), TLS required, strong generated password, separate credentials per environment; `$jsonSchema` validators; DB errors mapped to generic messages; backups + PITR; restore drill documented | config checklist, restore runbook |
| **G. Git/repo** | See Section 28 | CI + pre-commit |
| **H. Additional** | CSRF (10.1); CSP for SPA (`default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'*(only if Tailwind build requires; prefer hashed/none)*; connect-src 'self' API & WSS origins; img-src 'self' data: https:; frame-ancestors 'none'; object-src 'none'; base-uri 'self'`) delivered via Vercel headers; HTTPS only + HSTS (preload OPTIONAL); `Permissions-Policy`; clickjacking prevented via `frame-ancestors`; file uploads: **not supported in MVP** (avatar upload is OPTIONAL; if added: type allow-list by magic bytes, ≤ 1 MB, re-encode, random filenames, stored outside web root/object storage, no SVG); dependency scanning (npm audit/OSV + Dependabot); audit logging (17.11) | tests + scans |

### 21.2 Threat model (STRIDE summary; to be expanded in `docs/threat-model.md`)
| Threat | Example | Mitigation |
|---|---|---|
| Spoofing | Stolen/forged JWT | strict verification, short TTL, rotation, revocation |
| Tampering | Client sends price/userId/role | server-derived values, strict schemas |
| Repudiation | Admin denies action | immutable audit logs with requestId |
| Information disclosure | IDOR, verbose errors, user enumeration | scoped queries, generic errors/responses, field stripping |
| DoS | Brute force, expensive search, socket flooding | rate limits, limits on payload/subscriptions, timeouts, pagination caps |
| Elevation of privilege | Mass assignment `role`, missing middleware | allow-listed schemas, route-enumeration test, deny-by-default |
| Financial integrity | Race double-spend, float errors | transactions, conditional updates, Decimal, ledger reconciliation |

### 21.3 Incident / leaked-secret response (SECURITY.md + runbook)
If any secret is exposed (repo, logs, screenshot, build): (1) **treat as compromised immediately** — rotate/revoke at the provider (JWT secrets, DB user password, provider API key, SMTP key) **before** cleaning history; (2) redeploy with new secrets; invalidate sessions (rotating JWT secret invalidates access tokens; revoke refresh tokens); (3) review provider/DB/audit logs for misuse; (4) remove from history with `git filter-repo`/BFG **and** force-push, notify collaborators to re-clone, purge CI caches/forks as feasible — *deleting the file or adding to `.gitignore` does not remove it from history, and history rewriting never un-leaks a secret already public*; (5) add a Gitleaks rule/test to prevent recurrence; (6) post-incident note in `docs/runbooks`.

---

## 22. Jest Testing Strategy

**Layers:** `unit` (pure logic, services with mocked repos) · `integration` (Supertest + real MongoDB replica set in isolation) · `security` (dedicated suite) · `e2e` (OPTIONAL Playwright against local stack, mock provider) · frontend component/integration tests (RTL + user-event + MSW).

**Environment rules:** `NODE_ENV=test`; tests refuse to run unless `MONGODB_URI` database name ends with `_test` (guard in global setup, aborts otherwise — prevents destructive runs on non-test DBs); each worker uses its own DB name/collections; data cleaned per test file; external APIs always mocked (MSW/`nock`; provider tests use recorded fixtures); network egress blocked in unit tests; time controlled via fake timers; deterministic random seed.

**Coverage thresholds (jest `coverageThreshold`):**
- Global: statements/lines 70% → raised to **80%** by Phase 14; branches 70% → 75%.
- Per-path (enforced from the phase the module is built): `server/src/services/{trading,portfolio,auth}/**`, `utils/money.js`, `middlewares/{authenticate,authorize}` → **≥ 90% lines, ≥ 85% branches** (this realises the 80%+ "meaningful coverage for critical logic" target with margin).
- Coverage numbers are reported from CI artifacts; PRD/README may only cite them after they are actually produced.

**Test inventory (minimum; each maps to FR/SEC IDs):**

| Domain | Cases |
|---|---|
| Auth | register (valid, duplicate email/username, weak password, extra `role` key); login (valid, wrong password, unknown email same response/timing class, locked, suspended); Argon2id hash format & rehash; no plaintext/hash in responses; JWT: valid, expired, wrong signature, `alg:none`, wrong `aud/iss`, tampered payload, token issued before password change; refresh rotation, reuse detection revokes family, expired refresh, logout revokes; password reset single-use/expiry/session revocation |
| Authz | no token → 401; USER → admin routes 403; ADMIN OK; cross-user access to orders/portfolio/transactions/watchlist returns 404; body-supplied `userId` ignored; self-demotion/last-admin protection; **route-enumeration test** asserts all non-public routes require auth and all `/admin` require ADMIN |
| Trading | buy ok; insufficient funds; sell ok; insufficient shares; invalid quantity (0, −1, 1.5, huge, string, object); limit placement/reservation; limit execution at/through price; limit not executed above price; cancel releases reservation; cancel already-executed → 409; expiry; duplicate execution prevention (run matcher twice/parallel → one trade); **concurrency:** `Promise.all` of N conflicting orders (cash never < 0, holdings never < 0, ledger sum == cash); idempotency key behaviours; market-closed and stale-price rejections; transaction retry/rollback leaves no partial state (inject failure mid-transaction) |
| Money | decimal exactness (0.1+0.2 class cases), rounding half-even, serialization as strings, property-based test (fast-check, OPTIONAL) for invariants |
| Portfolio | totals, avg cost, realized/unrealized P/L, daily P/L with/without previousClose, allocation sums to 100%, ledger reconciliation |
| Market | provider mock; 429/5xx/timeouts → backoff, circuit breaker, stale flag; missing fields; search sanitization; cache TTL behaviour |
| API | validation errors shape, pagination bounds, unknown fields rejected, 404/405, error handler hides stack in production, envelope consistency |
| Security | NoSQL injection payloads (`{"$ne":null}`, `$gt`, `$where`, dotted keys) on login/search/params; XSS payloads in displayName/search stored inert and escaped on render; rate-limit triggers 429 (login, register, orders); CORS: disallowed origin gets no `Access-Control-Allow-Origin`, allowed origin works, preflight; security headers present; no leakage of `passwordHash`/tokens/stack/DB error text (deep-scan helper); CSRF: refresh without token/with bad Origin → 403; oversized body → 413; env validation fails on missing secrets; Swagger disabled/protected in production; cookies flags (`HttpOnly`, `Secure`, `SameSite`) |
| Frontend | login/register form validation & error display; protected & admin routes redirect; stock search debounce & empty/error states; watchlist add/remove optimistic UI + rollback on failure; order form validation, confirmation dialog, success/failure toast, double-submit prevented; dashboard skeleton/render; token not written to web storage (spy); axios refresh single-flight; a11y checks (`jest-axe`) on main pages |

"Avoid testing implementation details": tests assert behaviours/contracts (HTTP responses, DB state, rendered output), not private functions or component internals.

**Never claim a result without running it.** README badges/coverage numbers/"security audit passed" statements must come from real CI runs.

---

## 23. Error Handling

- Central `errorHandler` converts known `AppError(code, httpStatus, message, details?)`, Zod errors (400), Mongoose validation/duplicate-key (400/409, **sanitized, no index names**), JWT errors (401), and unknown errors (500 generic) into the envelope in Section 18; `requestId` included; stack traces only in non-production logs.
- `asyncHandler` wrapper (or Express 5 native) ensures rejected promises reach the handler; `unhandledRejection`/`uncaughtException` logged then graceful shutdown (restart by the platform).
- Error codes (stable, documented): `VALIDATION_ERROR, UNAUTHENTICATED, FORBIDDEN, NOT_FOUND, CONFLICT, RATE_LIMITED, INSUFFICIENT_FUNDS, INSUFFICIENT_SHARES, MARKET_CLOSED, PRICE_UNAVAILABLE, SYMBOL_NOT_TRADABLE, ACCOUNT_NOT_ACTIVE, INVALID_STATE_TRANSITION, IDEMPOTENCY_KEY_REUSED, PROVIDER_UNAVAILABLE, INTERNAL_ERROR`.
- Client: error boundary per route, toast for transient errors, inline field errors, retry UI for failed queries, offline/socket-disconnected banner.

## 24. UI/UX Requirements

- **Theme:** dark default with light option; design tokens in Tailwind config; typography Inter (UI) + tabular-nums monospace for prices; green/red semantic colors never the only signal (icons/signs/arrows too, color-blind safe).
- **Components:** app shell (sidebar desktop → bottom nav/drawer mobile), price ticker, stock table (sortable, virtualised if > 200 rows), candlestick/line chart with range selector and tooltip, trade ticket (Buy/Sell tabs, order type, quantity, estimate, confirm dialog), portfolio donut, order/transaction tables with filters and pagination, toast system, skeleton loaders, empty/error states, confirmation dialogs (focus trap, Esc to close).
- **Data honesty:** persistent "Paper trading — simulated" banner; data source badge + "as of" time near every price; delayed/stale styling.
- **Pages:** Public — Landing, Login, Register, Forgot/Reset password. Authenticated — Dashboard, Market overview, Stock explorer, Stock details, Trading terminal, Portfolio, Watchlist, Orders, Transaction history, Profile & settings. Admin — Dashboard, Users, Stocks, Orders, Audit logs. Each has loading, empty, error states and responsive layouts at 360/768/1280+ px.
- **Forms:** React Hook Form + Zod (same schemas as server where shareable); password strength meter; disabled-while-submitting; no autofill misuse (`autocomplete` attributes correct).
- **Accessibility:** per NFR-4; reduced-motion respected.

## 25. Performance Requirements
- DB: all list queries use indexes (verified with `explain()` in a test or review checklist; no collection scans on `orders`, `trades`, `transactions`); pagination capped at 100; projections used; `lean()` for reads.
- Caching: quote cache (memory/Redis) with request coalescing so N users viewing one symbol cause ≤ 1 provider call per TTL; HTTP caching headers on public/static assets; ETag on history.
- Frontend: route-level code splitting, lazy-loaded charts, image optimization (WebP/AVIF, width/height set, lazy-loading), memoized tables, debounced search (300 ms), socket subscriptions limited to visible symbols, unsubscribe on unmount.
- Sockets: room-based broadcast, coalesced updates ≤ 1/s/symbol, max 50 symbols per socket.
- Load test (k6/Artillery, OPTIONAL but recommended before release): 100 concurrent users, 10 min, error rate < 1%, p95 per NFR-2.
- Jobs: matcher cycle for 1,000 open orders completes < 2 s.

## 26. Deployment Architecture

| Component | Platform | Notes |
|---|---|---|
| SPA | Vercel | env `VITE_API_URL`, `VITE_WS_URL`; security headers (CSP, etc.) in `vercel.json`; SPA rewrites |
| API + Socket.IO | Render or Railway (single instance initially, WebSocket support confirmed) | `NODE_ENV=production`, health check `/health`, graceful shutdown, auto-deploy from `main` after CI success |
| DB | MongoDB Atlas (replica set) | per-env clusters/databases: `tradex_dev`, `tradex_test`, `tradex_prod`; backups/PITR; alerts |
| Email | SMTP/transactional provider | SPF/DKIM configured |
| Monitoring | Sentry (FE+BE), host logs, uptime ping on `/health` | PII scrubbing enabled |

**Environments:** *Development* (local, docker-compose for Mongo replica set, mock provider, mail catcher) · *Testing* (CI, ephemeral Mongo replica set, mocked HTTP) · *Staging* (OPTIONAL, mirror of prod with separate secrets) · *Production*.
**Cookies across domains:** if SPA and API are on different registrable domains, SameSite=Strict cookies will not be sent; deploy under one site (e.g., `app.tradex.example` and `api.tradex.example`, cookie `Domain` scoped appropriately) or use a Vercel rewrite proxy so API is same-site. Decision recorded in ADR-003; **this must be settled before Phase 4**.
**Build/run:** `npm ci && npm run build` (client), `npm ci && node server/src/server.js` (server, plain ES2022+ ESM). Deployment steps and rollback procedure in `docs/runbooks/deploy.md`.

## 27. Environment Variables Specification

All validated at startup (Zod); *Required in prod* = process refuses to start if absent/invalid. Values below are placeholders only.

**Server (`server/.env.example`)**
| Variable | Req (prod) | Description / validation |
|---|:-:|---|
| `NODE_ENV` | ✔ | `development|test|production` |
| `PORT` | – | default 5000 |
| `MONGODB_URI` | ✔ | `mongodb+srv://<user>:<password>@<cluster>/<db>`; test env db name must end `_test` |
| `JWT_ACCESS_SECRET` | ✔ | ≥ 32 random bytes (base64); generate with `openssl rand -base64 48` |
| `JWT_ISSUER`, `JWT_AUDIENCE` | ✔ | strings |
| `ACCESS_TOKEN_TTL` | – | default `15m` |
| `REFRESH_TOKEN_TTL_DAYS`, `REFRESH_TOKEN_MAX_DAYS` | – | 7, 30 |
| `COOKIE_DOMAIN` | – | for shared parent domain |
| `CSRF_SECRET` | ✔ | ≥ 32 bytes |
| `HMAC_IP_SECRET` | ✔ | ≥ 32 bytes (IP hashing) |
| `CORS_ORIGINS` | ✔ | comma-separated exact origins; `*` rejected in production |
| `TRUST_PROXY_HOPS` | ✔ (prod) | integer |
| `MARKET_PROVIDER` | – | `mock|<provider>` |
| `MARKET_API_KEY`, `MARKET_API_BASE_URL` | if real provider | placeholders only in example |
| `MARKET_RATE_LIMIT_PER_MIN` | – | from provider docs |
| `STALE_QUOTE_SECONDS` | – | default 60 |
| `SMTP_HOST/PORT/USER/PASS`, `EMAIL_FROM` | if email enabled | |
| `APP_BASE_URL` | ✔ | for email links (https in prod) |
| `ADMIN_BOOTSTRAP_EMAIL`, `ADMIN_BOOTSTRAP_PASSWORD` | seed only | used once by seed script then removed from env; script refuses weak password and refuses to run if an admin exists |
| `REDIS_URL` | optional | |
| `SENTRY_DSN` | optional | |
| `SWAGGER_ENABLED`, `SWAGGER_AUTH_*` | – | default false in prod |
| `LOG_LEVEL` | – | default `info` |
| `REQUIRE_EMAIL_VERIFICATION` | – | boolean |
| `ARGON2_MEMORY_KIB/TIME_COST/PARALLELISM` | – | defaults per 10.1 |

**Client (`client/.env.example`)** — public only: `VITE_API_URL`, `VITE_WS_URL`, `VITE_APP_ENV`. **Rule:** anything prefixed `VITE_` is shipped to every visitor; CI fails if a `VITE_` variable name matches `/SECRET|KEY|TOKEN|PASSWORD|DSN_PRIVATE/i` (except explicitly allow-listed public keys).

## 28. Git and GitHub Security Policy

1. `.gitignore` (day-0, before first commit): `.env`, `.env.*` (except `.env.example`), `*.pem`, `*.key`, `*.p12`, `service-account*.json`, `credentials*`, `*.sqlite`, `coverage/`, `node_modules/`, `dist/`, logs, backups/dumps (`*.bson`, `*.archive`), editor/OS files.
2. **Pre-commit (Husky):** lint-staged (ESLint, Prettier) + `gitleaks protect --staged`. **CI:** `gitleaks detect` on full history on every PR and weekly schedule.
3. GitHub settings: secret scanning + push protection ON; Dependabot alerts/updates ON; branch protection on `main` (PR required, ≥ 1 review or self-review documented for solo, all checks required, no force-push, signed commits OPTIONAL); CODEOWNERS for `server/src/middlewares`, `services/trading`, `.github/workflows`; least-privilege `GITHUB_TOKEN` permissions in workflows; secrets only in GitHub Actions/host secret stores; third-party Actions pinned to commit SHA.
4. Before first public push and before every release: run full-history secret scan; if anything is found follow 21.3 (rotate first).
5. Never commit real keys in tests, docs, screenshots, or Swagger examples; use obviously fake values (`REPLACE_ME`).
6. `SECURITY.md` with responsible-disclosure contact; `docs/runbooks/secret-rotation.md` lists every secret, where it lives, how to rotate, and the blast radius.

## 29. CI/CD Pipeline (GitHub Actions)

**On every PR / push:**
1. Install (`npm ci`) with cache.
2. Lint (ESLint incl. security rules) + Prettier `--check`.
3. Gitleaks (full history) and `depcheck` (unused deps).
4. Unit tests with coverage (thresholds enforced).
5. Integration + security tests (services: MongoDB replica set container).
6. Dependency audit (`npm audit --omit=dev --audit-level=high` / OSV-Scanner) — fail on high/critical unless a documented, time-boxed exception exists in `docs/security-exceptions.md`.
7. Build client and server; scan client build for secret patterns.
8. (OPTIONAL) CodeQL, Trivy on Docker image, Lighthouse CI, Playwright e2e.
9. Upload coverage and test reports as artifacts.

**On merge to `main`:** all above → deploy API (Render/Railway deploy hook) and SPA (Vercel) → post-deploy smoke test (`/health`, login with seeded smoke user in staging only) → automatic rollback/redeploy-previous instructions in runbook. Production deploy requires green checks; manual approval gate via GitHub Environments (OPTIONAL).

## 30. Development Phases

Legend: **O**=Objectives, **T**=Tasks, **D**=Dependencies, **Del**=Deliverables, **AC**=Acceptance criteria, **Test**=Testing requirements.

**Phase 1 — Planning & architecture.** O: approved PRD, ADRs. T: finalize assumptions (A1–A9), choose provider, cookie/domain strategy (ADR-003), threat model draft, API contract skeleton. D: none. Del: PRD v1 approved, ADR-001…005, threat-model.md. AC: all open decisions in Section 32 resolved or tracked. Test: PRD review checklist (Section 35).

**Phase 2 — Repo & dev environment.** T: monorepo/workspaces in JavaScript (ESM), ESLint/Prettier, Husky+lint-staged, Gitleaks hook, `.gitignore`, `.env.example`, docker-compose (Mongo replica set), CI skeleton, README stub. D: P1. Del: green CI on empty app; pre-commit blocks a planted fake secret. AC: fresh clone → `npm ci && npm run dev` works in ≤ 10 min per README. Test: CI smoke; secret-hook test.

**Phase 3 — Database design & config.** T: env validator, DB connection (TLS, timeouts, no-op on missing URI → exit), all models/indexes/`$jsonSchema`, money utils, seed scripts (stocks, admin bootstrap). D: P2. Del: models, migrations/index-sync script, `utils/money.js`. AC: invalid documents rejected; indexes verified. Test: model validation, money util exhaustive tests (≥ 95%), env validation tests, test-DB guard.

**Phase 4 — Authentication & authorization.** T: register/login/refresh/logout, hashing, JWT, rotation + reuse detection, lockout, password reset, CSRF, rate limiters, helmet/CORS, error handler, audit logging, RBAC middleware, route-enumeration test, admin seed. D: P3. Del: Auth API + OpenAPI. AC: AC-AUTH-*, AC-AZ-*, AC-SEC-* pass. Test: full auth/authz/security suites.

**Phase 5 — Stock market module.** T: provider interface, Mock + one real adapter, cache, rate-limit budget, circuit breaker, endpoints, stale logic, source badges. D: P3–4. Del: market endpoints, provider docs (limits, delay, terms). AC: AC-MKT-1; no fabricated prices when real provider selected. Test: provider contract tests with fixtures; failure injection; search sanitization.

**Phase 6 — Watchlist.** T: model/service/endpoints/cap/idempotency. D: P4–5. AC: no duplicates; owner-scoped. Test: unit + integration + IDOR.

**Phase 7 — Trading engine.** T: portfolio init, order service, validation, reservation, transactions, matcher & expirer jobs, ledger, idempotency, cancel, estimate endpoint, reconciliation job. D: P4–5 (+P8 formulas partially). Del: engine + docs of rules. AC: AC-TRD-*, scenarios 20.10; zero invariant violations in concurrency test (≥ 200 parallel ops). Test: full trading suite, failure-injection rollback, ≥ 90% coverage on module.

**Phase 8 — Portfolio management.** T: summary/holdings/allocation/daily P/L, ledger/trade history endpoints. D: P7. AC: AC-PF-1 and fixtures. Test: formula fixtures, reconciliation.

**Phase 9 — Admin dashboard (backend + UI later).** T: stats, user mgmt, stock mgmt, order monitor, suspicious flags, audit logs, settings, admin re-auth. D: P4, P7. AC: AC-AZ-2; all admin mutations audited; self-demotion/last-admin protections. Test: admin authz matrix test over every admin route.

**Phase 10 — Frontend integration & UI.** T: design system, auth flow with in-memory token + silent refresh, all pages, charts, trade ticket, admin UI, responsive and a11y pass, CSP. D: P4–9. AC: AC-UI-1; Lighthouse targets (NFR-3). Test: RTL suite, jest-axe.

**Phase 11 — Real-time updates.** T: Socket.IO auth, rooms, quote/order/portfolio events, throttling, reconnection, backoff. D: P5, P7, P10. AC: order execution reflected in UI < 2 s; unauthorized room join impossible. Test: socket integration tests (auth, rooms, rate limits).

**Phase 12 — Jest unit & integration testing completion.** T: close coverage gaps, flaky-test elimination, thresholds raised, e2e (OPTIONAL). D: all. AC: thresholds met in CI. Test: coverage report review.

**Phase 13 — Security audit & remediation.** T: execute the Section 35 quality gates, dependency audit, header/CORS/rate-limit verification against deployed staging, manual IDOR/privilege-escalation review, secret scan of full history, ZAP baseline scan (OPTIONAL), fix findings, write results in `docs/security-report.md` **containing only checks actually run, with dates/tool versions/outputs**. D: P1–12. AC: no open critical/high findings. Test: security suite + scans.

**Phase 14 — Deployment & CI/CD.** T: provision Atlas (least-privilege user, IP policy, backups, restore drill), Render/Railway, Vercel, domains/HTTPS, env vars, GitHub Actions deploy, monitoring/alerts. D: P13. AC: production smoke test green; restore drill documented. Test: post-deploy smoke, header scan on production.

**Phase 15 — Final documentation & GitHub prep.** T: README (setup, architecture diagram, screenshots, honest data disclaimer), API docs, SECURITY.md, runbooks, license, final full-history secret scan, demo account policy. D: all. AC: Section 35 checklist complete. Test: new-clone walkthrough by someone else.

## 31. Milestones

| M | Content | Exit criteria |
|---|---|---|
| M1 | Phases 1–3 | CI green, models & money utils tested |
| M2 | Phases 4–6 | Secure auth + market + watchlist API with tests |
| M3 | Phases 7–9 | Trading, portfolio, admin backend complete; concurrency tests pass |
| M4 | Phases 10–11 | Full UI + real-time |
| M5 | Phases 12–13 | Coverage thresholds + security audit report |
| M6 | Phases 14–15 | Live deployment + final docs |

(Durations are deliberately not fixed here; estimate after Phase 1. A solo-developer plan is typically measured in weeks per milestone, not days.)

## 32. Risks and Mitigations

| ID | Risk | Likelihood/Impact | Mitigation |
|---|---|---|---|
| R1 | Market data provider limits/licensing prevent display or redistribution | M/H | Mock provider default, adapter pattern, caching/coalescing, read provider ToS, show attribution/delay |
| R2 | Race conditions corrupt balances | M/H | Transactions + conditional updates + idempotency + concurrency tests + reconciliation job |
| R3 | MongoDB transactions unavailable (standalone Mongo) | M/H | Require replica set in all envs (A7) |
| R4 | Floating-point/rounding bugs | M/H | Decimal128 + decimal.js + lint ban + fixtures |
| R5 | Token theft / XSS | M/H | No web storage for tokens, CSP, React escaping, rotation, short TTL |
| R6 | Cross-site cookie issues between Vercel/Render domains | H/M | Same-site domain plan or proxy (ADR-003) before Phase 4 |
| R7 | Secret leak via Git/CI/logs | M/H | Hooks, scanning, redaction, rotation runbook |
| R8 | Free-tier hosting cold starts/WebSocket limits | H/L | Document; keep-alive ping OPTIONAL; verify WS support |
| R9 | Scope creep | H/M | MANDATORY/OPTIONAL labels; partial fills & MFA deferred |
| R10 | Users mistake simulation for real trading | L/H | Persistent banner, ToS, labelled data/fills |
| R11 | Dependency vulnerabilities/supply chain | M/M | Lockfile, audit, Dependabot, SHA-pinned Actions, minimal deps |
| R12 | Abuse of public demo (spam registrations, resource exhaustion) | M/M | Rate limits, optional CAPTCHA, email verification, registration kill-switch setting |

## 33. Future Enhancements (all OPTIONAL, post-MVP)
Partial fills and order-book simulation; stop/stop-limit orders; fractional shares; TOTP/WebAuthn MFA (especially for admins); FIFO tax lots; leaderboards/contests; price alerts; Redis + BullMQ; Socket.IO Redis adapter; multi-currency; Atlas Search; PWA/mobile; export statements (PDF/CSV); AI-generated portfolio insights (clearly non-advice); OAuth login; e2e visual regression.

## 34. Definition of Done

A requirement/story is **Done** only when: (1) code reviewed and merged via PR; (2) acceptance criteria implemented; (3) unit + integration tests written and **passing in CI**; (4) security tests for any new endpoint (authN, authZ, validation, rate limit) added; (5) OpenAPI updated; (6) lint/format clean; (7) no new high/critical dependency issues; (8) no secrets in diff (Gitleaks); (9) error/empty/loading states handled in UI; (10) accessibility checked for new UI; (11) docs/ADR updated; (12) coverage thresholds not reduced.

## 35. Final Quality Checklist

**Mandatory pre-deployment gates (each must be actually executed; record evidence link/date):**
- [ ] ESLint passes
- [ ] Prettier check passes
- [ ] Unit tests pass
- [ ] Integration tests pass
- [ ] Security test suite passes
- [ ] Critical-logic coverage ≥ thresholds (Section 22)
- [ ] Gitleaks full-history scan: 0 findings (or findings rotated + documented)
- [ ] `npm audit`/OSV: no unmitigated critical/high
- [ ] Production build succeeds (client + server)
- [ ] Env validation fails closed when secrets are missing; no `VITE_` secrets
- [ ] `NODE_ENV=production` verified: no stack traces, Swagger disabled/protected, no debug logs
- [ ] All `/admin` routes verified ADMIN-only (automated route-enumeration test)
- [ ] Ownership/IDOR tests pass for orders, trades, transactions, watchlist, portfolio
- [ ] Security headers & CORS verified on deployed environment
- [ ] Rate limits verified on deployed environment (behind correct `trust proxy`)
- [ ] Atlas: least-privilege user, TLS, network restriction decision documented, backups on, restore drill done
- [ ] Ledger reconciliation job passes on seeded + test data
- [ ] "Paper trading / simulated data" disclosures visible in UI and README
- [ ] SECURITY.md, runbooks (secret rotation, restore, incident) present

**PRD self-review (completed during drafting):**
- *Contradictions resolved:* "no JS floats for money" ↔ API returns money as strings; partial-fill status kept in enum but out of MVP; Redux Toolkit chosen over Zustand; **plain JavaScript (ES2022+ ESM) chosen via language override** (all `.ts`/`.tsx` converted to `.js`/`.jsx`, compensated with Zod `.strict()`, JSDoc, strict ESLint, and Jest coverage); cookie-prefix/path conflict (`__Host-` needs `Path=/`) flagged for ADR-003.
- *Known open decisions:* market provider (R1), exact domain/cookie topology (R6), Atlas network-access model, whether email verification is enabled for the demo, whether admin re-auth/MFA is MVP.
- *Known limits of this document:* no security audit, test run, or coverage figure has been executed; all such statements above are **requirements**, not results.

---
**Approval gate:** Implementation starts only after this PRD is approved and Phase 1 is explicitly requested.
