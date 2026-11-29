# ADR-003: Authentication Tokens, Refresh Rotation & Cookie Topology

- **Status:** Accepted (Option A — Vercel Rewrite Proxy / Same-Site Domain + `__Host-tx_rt`)
- **Date:** 2026-11-25 (Updated post-review)
- **Deciders:** Project Owner, Lead Architect, Security Engineer

---

## 1. Context

TradeX requires an XSS-resilient and CSRF-resilient authentication mechanism for a React SPA (`client/`) interacting with an Express API (`server/`):

- **XSS Threat to Web Storage:** Storing JWT access tokens or refresh tokens in `localStorage` or `sessionStorage` exposes tokens to exfiltration via any Cross-Site Scripting (XSS) vulnerability.
- **CSRF Threat to Cookies:** Storing refresh tokens in HTTP-only cookies protects against script theft, but exposes cookie-authenticated endpoints (`/api/v1/auth/refresh`, `/api/v1/auth/logout`) to Cross-Site Request Forgery (CSRF).
- **Cookie Prefix Constraints (RFC 6265bis):**
  - Section 10.1 of the PRD noted the browser cookie prefix rules:
    - **`__Host-` Prefix:** MUST be set with `Secure`, MUST NOT specify a `Domain` attribute (host-scoped), and **MUST specify `Path=/`**. If `Path` is set to anything else (such as `/api/v1/auth`), modern browsers will reject and drop the cookie.
    - **`__Secure-` Prefix:** Requires `Secure`, but permits a sub-path such as `Path=/api/v1/auth`.
- **Prohibition of `SameSite=None`:**
  - Third-party cookies with `SameSite=None; Secure` are increasingly partitioned (CHIPS) or blocked by modern browsers (Safari ITP, Chrome Privacy Sandbox).
  - `SameSite=None` exposes endpoints to cross-site request inclusion and relies entirely on CSRF tokens without browser-level origin defense.
  - Therefore, `SameSite=None` is **strictly prohibited** in all environments (production, staging, and development).

---

## 2. Decision

### 2.1. Access Token (JWT)

- **Short TTL:** `15m` (`ACCESS_TOKEN_TTL`), signed with `HS256`, explicit algorithm allow-list (`alg: ['HS256']`, rejecting `alg: none`), verifying `iss`, `aud`, `exp` (clock tolerance ≤ 5s), and checking `iat >= passwordChangedAt`.
- **Storage:** Kept **in-memory only** on the frontend (Redux store / module closure). Never written to `localStorage`, `sessionStorage`, or IndexedDB.
- **Refresh Flow:** The RTK Query / Axios client maintains a single-flight refresh mutex on `401 Unauthorized` and retries the original request once.

### 2.2. Refresh Token (Opaque + Rotation + Family Reuse Detection)

- 256-bit cryptographically secure random opaque token (`crypto.randomBytes(32)`).
- The database (`refreshtokens` collection) stores **only the SHA-256 hash** of the token, `familyId`, `expiresAt` (7-day sliding, 30-day absolute max), `rotatedAt`, `revokedAt`, `replacedByHash`, truncated `userAgent`, and HMAC-hashed IP (`HMAC_IP_SECRET`).
- **Rotation on Every Use:** Every call to `/api/v1/auth/refresh` rotates the token within the same `familyId`.
- **Automatic Reuse Detection:** If an already-rotated or revoked token is presented, the entire `familyId` is immediately revoked (`isRevoked: true`), an audit event `TOKEN_REUSE_DETECTED` is written to `auditlogs`, and HTTP 401 is returned.

### 2.3. Refresh Cookie Attributes (Strict RFC 6265bis Compliance)

| Environment              | Cookie Name    | `Path` | `Domain`    | `SameSite` | `Secure` | `HttpOnly` | Rationale                                                                                                                     |
| ------------------------ | -------------- | ------ | ----------- | ---------- | -------- | ---------- | ----------------------------------------------------------------------------------------------------------------------------- |
| **Production / Staging** | `__Host-tx_rt` | `/`    | _(Omitted)_ | `Strict`   | `true`   | `true`     | Fully complies with RFC 6265bis. Bound to exact host; cannot be overwritten by subdomains; `SameSite=Strict` blocks all CSRF. |
| **Local Development**    | `tx_rt`        | `/`    | _(Omitted)_ | `Strict`   | `false`  | `true`     | Local HTTP (`http://localhost`); modern browsers reject `__Host-` and `Secure` over plain HTTP.                               |

### 2.4. Hosting Topology: Strictly Same-Site / Reverse Proxy

Because `SameSite=Strict` is mandated and `SameSite=None` is forbidden:

1. **Option A (Vercel SPA + Render/Railway API via Rewrite Proxy):**
   - Vercel `vercel.json` rewrites `/api/*` requests to the backend API origin (`https://api.tradex.example.com`).
   - The browser views all API requests as same-origin (`/api/v1/*`), allowing `SameSite=Strict` cookies to flow seamlessly without third-party cookie restrictions.
2. **Option B (Shared Parent Domain):**
   - SPA at `tradex.example.com` and API at `api.tradex.example.com`.
   - Requests between subdomains are same-site (same eTLD+1), supporting `SameSite=Strict` for top-level interactions and navigation.
3. **No `SameSite=None` Fallback:**
   - In staging environments, teams must use a reverse proxy or same-site domain. Cross-origin `SameSite=None` deployments are not supported.

### 2.5. CSRF Defenses on Cookie Endpoints

All cookie-authenticated endpoints (`/api/v1/auth/refresh`, `/api/v1/auth/logout`) enforce three defense-in-depth layers:

1. **`SameSite=Strict` Cookie Policy:** Browser suppresses the cookie on any cross-site request.
2. **Strict `Origin` Check:** Request `Origin` header must match an entry in `CORS_ORIGINS`.
3. **Custom Header / Double-Submit CSRF Token:** Requires `X-CSRF-Token` header matching the signed CSRF secret.

---

## 3. Consequences

- **Positive:**
  - Full compliance with RFC 6265bis: `__Host-` prefix is valid because `Path=/` and no `Domain` is specified.
  - Complete elimination of cross-site cookie tracking risks and third-party cookie blocking issues by rejecting `SameSite=None`.
  - In-memory JWT storage completely isolates access tokens from persistent browser XSS.
- **Negative:**
  - Staging deployments cannot use mismatched third-party origins (e.g. raw `vercel.app` to `onrender.com`) without a reverse proxy rewrite rule in `vercel.json`. This tradeoff is required for strict security.
