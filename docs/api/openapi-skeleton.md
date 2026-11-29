# TradeX API Contract Skeleton (v1)

- **Base URL:** `/api/v1`
- **Content-Type:** `application/json` (strict JSON, 10 KB default limit)
- **Timestamps:** ISO-8601 UTC strings
- **Money fields:** Decimal strings (2 dp for cash/balances/notional/P&L, 4 dp for share prices/avgCost)
- **OpenAPI 3.1:** Generated from Zod schemas via `@asteasolutions/zod-to-openapi` and served at `/api/docs` (disabled or auth-protected when `NODE_ENV=production`).

## 1. Standard Response Envelope

### Success

```json
{
  "success": true,
  "data": {},
  "meta": { "page": 1, "limit": 20, "total": 0 },
  "requestId": "uuid"
}
```

(`meta` is included on paginated endpoints.)

### Error

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Human-readable safe summary",
    "details": [{ "field": "quantity", "message": "Expected integer >= 1" }]
  },
  "requestId": "uuid"
}
```

## 2. Canonical Error Codes

- `VALIDATION_ERROR` (400)
- `UNAUTHENTICATED` (401)
- `FORBIDDEN` (403)
- `NOT_FOUND` (404)
- `METHOD_NOT_ALLOWED` (405, includes `Allow` header)
- `CONFLICT` (409)
- `IDEMPOTENCY_KEY_REUSED` (409)
- `INVALID_STATE_TRANSITION` (409)
- `PAYLOAD_TOO_LARGE` (413)
- `GONE` (410 — expired/used reset or verification token)
- `INSUFFICIENT_FUNDS` (422)
- `INSUFFICIENT_SHARES` (422)
- `MARKET_CLOSED` (422)
- `PRICE_UNAVAILABLE` (422)
- `SYMBOL_NOT_TRADABLE` (422)
- `ACCOUNT_NOT_ACTIVE` (422)
- `INVALID_LIMIT_PRICE` (422)
- `TOO_MANY_OPEN_ORDERS` (422)
- `ACCOUNT_LOCKED` / `RATE_LIMITED` (423 / 429, includes `Retry-After`)
- `PROVIDER_UNAVAILABLE` (503)
- `INTERNAL_ERROR` (500)

## 3. Endpoint Inventory

### 3.1 System (Public)

| Method | Path             | Auth                             | Notes                                 |
| ------ | ---------------- | -------------------------------- | ------------------------------------- |
| `GET`  | `/api/v1/health` | None                             | Liveness probe; no dependency details |
| `GET`  | `/api/v1/ready`  | None (restricted detail in prod) | DB + market provider readiness        |

### 3.2 Auth (`/api/v1/auth`)

| Method   | Path                       | Auth / Guards                    | Request                                      | Success                                                               |
| -------- | -------------------------- | -------------------------------- | -------------------------------------------- | --------------------------------------------------------------------- |
| `POST`   | `/auth/register`           | Public + IP rate limit           | `{ email, username, displayName, password }` | `201` `{ user }` (+ `{ accessToken, expiresIn }` if verification off) |
| `POST`   | `/auth/login`              | Public + IP rate limit + lockout | `{ email, password }`                        | `200` `{ accessToken, expiresIn, user }` + `Set-Cookie` refresh       |
| `POST`   | `/auth/refresh`            | Refresh cookie + CSRF + Origin   | —                                            | `200` `{ accessToken, expiresIn }` + rotated refresh cookie           |
| `POST`   | `/auth/logout`             | Refresh cookie + CSRF + Origin   | —                                            | `204` (clears cookie, revokes family)                                 |
| `POST`   | `/auth/logout-all`         | `authenticate`                   | —                                            | `204` (revokes all user refresh families)                             |
| `POST`   | `/auth/forgot-password`    | Public + IP/email rate limit     | `{ email }`                                  | `202` generic message                                                 |
| `POST`   | `/auth/reset-password`     | Public                           | `{ token, password }`                        | `200`                                                                 |
| `POST`   | `/auth/verify-email`       | Public                           | `{ token }`                                  | `200`                                                                 |
| `POST`   | `/auth/change-password`    | `authenticate`                   | `{ currentPassword, newPassword }`           | `200` (revokes other sessions)                                        |
| `GET`    | `/auth/sessions` _(O)_     | `authenticate`                   | —                                            | `200` active refresh families                                         |
| `DELETE` | `/auth/sessions/:id` _(O)_ | `authenticate`                   | —                                            | `204`                                                                 |

### 3.3 Users (`/api/v1/users`)

| Method   | Path              | Auth           | Request / Query                                | Success               |
| -------- | ----------------- | -------------- | ---------------------------------------------- | --------------------- |
| `GET`    | `/users/me`       | `authenticate` | —                                              | `200` profile         |
| `PATCH`  | `/users/me`       | `authenticate` | `{ displayName?, preferences? }` (`.strict()`) | `200` updated profile |
| `DELETE` | `/users/me` _(O)_ | `authenticate` | `{ password }`                                 | `204`                 |

### 3.4 Market (`/api/v1/stocks`, `/api/v1/market`)

All require `authenticate` (`USER` or `ADMIN`). `:symbol` matches `^[A-Za-z.\-]{1,10}$`.

| Method | Path                      | Query                               | Notes                                                                          |
| ------ | ------------------------- | ----------------------------------- | ------------------------------------------------------------------------------ |
| `GET`  | `/stocks`                 | `q?, sector?, sort?, page?, limit?` | Paginated (`limit <= 100`)                                                     |
| `GET`  | `/stocks/:symbol`         | —                                   | Quote + source badge (`LIVE-DELAYED`/`SIMULATED`/`STALE`) + `asOf` + `isStale` |
| `GET`  | `/stocks/:symbol/history` | `range=1D\|1W\|1M\|3M\|1Y\|5Y`      | ETag supported                                                                 |
| `GET`  | `/stocks/:symbol/profile` | —                                   | Company metadata                                                               |
| `GET`  | `/market/overview`        | —                                   | Market status + top movers/indices                                             |
| `GET`  | `/market/trending`        | —                                   | Trending tradable symbols                                                      |
| `GET`  | `/market/movers`          | `type=gainers\|losers`              | Top 10 tradable movers                                                         |
| `GET`  | `/market/status`          | —                                   | Session open/closed + schedule                                                 |

### 3.5 Watchlist (`/api/v1/watchlist`)

All require `authenticate`; owner derived from `req.auth.userId`.

- `GET /watchlist` — list user's symbols (max 100) with live quotes & source badges.
- `POST /watchlist` `{ symbol }` — idempotent add (`201` created or `200` if already present).
- `DELETE /watchlist/:symbol` — idempotent remove (`204`).

### 3.6 Orders (`/api/v1/orders`)

All require `authenticate`; owner derived from `req.auth.userId`; non-owned `:id` returns `404`.

- `POST /orders` — requires `Idempotency-Key` header (8–64 chars); body `{ symbol, side, type, quantity, limitPrice?, timeInForce? }`; `201` order, `409` idempotency conflict, `422` business rejection.
- `POST /orders/estimate` — pre-trade estimate (no side effects).
- `GET /orders` — paginated own orders (`status?, symbol?, side?, from?, to?, page?, limit?`).
- `GET /orders/:id` — own order (`404` if missing or owned by another user).
- `DELETE /orders/:id` — cancel own `PENDING`/`OPEN` order (`409` if already terminal).

### 3.7 Portfolio, Ledger & Trades

All require `authenticate`; owner derived from `req.auth.userId`.

- `GET /portfolio/summary`
- `GET /portfolio/holdings`
- `GET /portfolio/allocation`
- `GET /portfolio/performance?range=` _(O)_
- `GET /transactions` (paginated immutable cash ledger)
- `GET /trades` (paginated immutable executions)

### 3.8 Admin (`/api/v1/admin`)

All require `authenticate` + `authorize('ADMIN')` (`120 req/min/user`). All mutations and read-only user-data views create `auditlogs` entries.

- `GET /admin/stats`
- `GET /admin/users` · `GET /admin/users/:id`
- `PATCH /admin/users/:id/status` `{ status, reason }`
- `PATCH /admin/users/:id/role` `{ role }` _(re-auth check)_
- `POST /admin/users/:id/revoke-sessions`
- `GET /admin/users/:id/portfolio` · `GET /admin/users/:id/orders`
- `GET /admin/stocks` · `POST /admin/stocks` · `PATCH /admin/stocks/:symbol`
- `PATCH /admin/stocks/:symbol/trading` `{ isTradable, reason }`
- `GET /admin/orders`
- `GET /admin/audit-logs`
- `GET /admin/suspicious`
- `GET /admin/settings` · `PATCH /admin/settings`

### 3.9 Socket.IO Events

- Handshake auth: `auth.token` (access JWT verified server-side).
- Rooms: `user:{userId}` (auto-joined server-side), `stock:{SYMBOL}` (client subscribe/unsubscribe, max 50 symbols/socket, validated against `stocks`).
- Server → Client: `quote:update` (≤ 1/s/symbol), `order:update`, `portfolio:update`, `market:status`, `system:notice`.
