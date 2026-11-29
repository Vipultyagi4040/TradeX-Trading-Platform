# Runbook: Production Deployment & Rollback

- **System:** TradeX MERN Paper-Trading Platform
- **Architecture:** Vercel (React Vite SPA) + Render/Railway (Node.js ESM Express API + Socket.IO) + MongoDB Atlas (M10+ Replica Set)
- **Document Version:** 1.0 (Phase 14)
- **Last Updated:** 2026-11-25

---

## 1. Pre-Deployment Verification Checklist

Before initiating any deployment to staging or production:

1. **Continuous Integration Green:**
   - Confirm all GitHub Actions checks on `main` passed: Lint, Format, Depcheck, Unit Tests, Integration Tests, Security Suite, and Vite build.
2. **Secret Scan Clean:**
   - Ensure Gitleaks report shows `0 findings` and client build asset scan (`dist/assets/*.js`) contains zero server secret names.
3. **Database Migrations & Indexes:**
   - Confirm all Mongoose schema indexes are synchronized:
     ```bash
     npm --workspace=server run db:sync
     ```
4. **Environment Configuration:**
   - Verify all required production environment variables are present in host secret stores.

---

## 2. Platform 1: Frontend SPA Deployment (Vercel)

### Project Configuration

- **Framework Preset:** Vite
- **Root Directory:** `client`
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- **Install Command:** `npm ci`

### Environment Variables (Vercel Dashboard)

| Variable       | Value                            | Description                              |
| -------------- | -------------------------------- | ---------------------------------------- |
| `VITE_API_URL` | `/api/v1`                        | Reverse-proxy or direct API endpoint URL |
| `VITE_WS_URL`  | `https://api.tradex.example.com` | Socket.IO server WebSocket URL           |
| `VITE_APP_ENV` | `production`                     | Runtime mode identifier                  |

> [!IMPORTANT]
> Never set any server secret (`JWT_*`, `MONGODB_URI`, `CSRF_SECRET`, `HMAC_IP_SECRET`) in Vercel environment variables. Only `VITE_` public variables are permitted in the client workspace.

### Security Headers & Proxy (`vercel.json`)

The client includes `vercel.json` delivering:

- Content-Security-Policy (`default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self' https: wss:; frame-ancestors 'none';`)
- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY`
- `Referrer-Policy: no-referrer`
- `Permissions-Policy: camera=(), microphone=(), geolocation=()`
- SPA rewrite routing (`/((?!api/).*)` -> `/index.html`)

---

## 3. Platform 2: Backend API & Socket.IO Deployment (Render / Railway)

### Service Configuration

- **Environment:** Node.js (Node.js >= 20.x LTS)
- **Root Directory:** `server`
- **Build Command:** `npm ci`
- **Start Command:** `node src/server.js`
- **Health Check Path:** `/api/v1/health`
- **Auto-Deploy:** Enabled on merge to `main` via Deploy Hook URL

### Production Environment Variables

| Variable                 | Type / Constraints                                    | Purpose                                            |
| ------------------------ | ----------------------------------------------------- | -------------------------------------------------- |
| `NODE_ENV`               | `production`                                          | Enforces production hardening, disables debug logs |
| `PORT`                   | `5000` (or host assigned `$PORT`)                     | HTTP and WebSocket listener port                   |
| `MONGODB_URI`            | `mongodb+srv://...`                                   | Dedicated Atlas cluster URI (`tradex_prod`)        |
| `JWT_ACCESS_SECRET`      | >= 32 random base64 bytes                             | Signs HS256 access tokens                          |
| `JWT_ISSUER`             | `tradex-api`                                          | JWT token issuer validation                        |
| `JWT_AUDIENCE`           | `tradex-client`                                       | JWT token audience validation                      |
| `ACCESS_TOKEN_TTL`       | `15m`                                                 | Short-lived access token duration                  |
| `REFRESH_TOKEN_TTL_DAYS` | `7`                                                   | Rotation window                                    |
| `REFRESH_TOKEN_MAX_DAYS` | `30`                                                  | Inactivity absolute ceiling                        |
| `CSRF_SECRET`            | >= 32 bytes                                           | Signs custom double-submit CSRF tokens             |
| `HMAC_IP_SECRET`         | >= 32 bytes                                           | Anonymizes IP addresses in audit logs              |
| `CORS_ORIGINS`           | Exact origins (e.g. `https://app.tradex.example.com`) | Rejects wildcard `*` in production                 |
| `TRUST_PROXY_HOPS`       | `1`                                                   | Correct proxy hop count for rate limiters          |
| `MARKET_PROVIDER`        | `mock` or `finnhub`                                   | Market data adapter selection                      |
| `STALE_QUOTE_SECONDS`    | `60`                                                  | Circuit-breaker staleness threshold                |
| `SWAGGER_ENABLED`        | `false`                                               | Disables interactive Swagger UI in production      |
| `LOG_LEVEL`              | `info`                                                | Pino log level                                     |

---

## 4. Domain & Cookie Topology (ADR-003)

- **Domain Model:** TradeX deploys under a unified parent domain (`app.tradex.example.com` for SPA, `api.tradex.example.com` for REST/WSS).
- **Refresh Token Cookie:** Issued as `__Host-tx_rt` with:
  - `Path=/` (mandatory per RFC 6265bis for `__Host-` cookies; modern browsers reject `__Host-` with subpaths)
  - `Secure=true`
  - `HttpOnly=true`
  - `SameSite=Strict` (mandatory; `SameSite=None` is prohibited in all environments including staging)
  - No `Domain` attribute (host-scoped).
- **Staging / Cross-Origin Policy:** `SameSite=None` is strictly forbidden. Staging environments must deploy under a shared root domain or route through a reverse proxy (e.g. Vercel `/api/*` rewrite proxy) to maintain `SameSite=Strict`.

---

## 5. Post-Deployment Verification (Smoke Test)

Immediately after deployment completes, run the automated production smoke test:

```bash
# Against staging or production URL
npm --workspace=server run smoke:prod -- https://api.tradex.example.com
```

The smoke test asserts:

1. `GET /api/v1/health` -> HTTP 200 `{ success: true, data: { status: "ok" } }`
2. `GET /api/v1/ready` -> HTTP 200 `{ success: true, data: { status: "ready" } }`
3. Security headers check: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `X-Powered-By` absent.
4. CORS check: Unauthorized origin receives no CORS approval headers.
5. Body limit check: Payload > 10 KB returns HTTP 413.
6. Auth gate check: Protected `/api/v1/orders` returns HTTP 401 unauthenticated.

---

## 6. Rollback Procedure

If any step in the post-deployment smoke test fails, execute an immediate rollback:

### Vercel (Frontend Rollback)

1. Navigate to **Vercel Dashboard -> Deployments**.
2. Locate the previous stable deployment.
3. Click the **...** menu -> **Promote to Production** (instant zero-downtime traffic switch, < 10 seconds).

### Render / Railway (Backend Rollback)

1. Navigate to **Render Dashboard -> Service -> Deploys** (or Railway Deployments).
2. Click **Rollback** to the previous healthy deployment SHA.
3. Wait for green health check (`/api/v1/health`).
4. Re-run `npm --workspace=server run smoke:prod`.
