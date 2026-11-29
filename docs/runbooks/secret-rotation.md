# Runbook: Secret Rotation & Credential Compromise Response

This runbook outlines mandatory, step-by-step procedures for rotating credentials, tokens, and cryptographic secrets across TradeX environments.

---

## 1. Golden Rules of Secret Rotation

1. **Rotate at the Provider First:** Always revoke or provision new credentials at the authoritative source (MongoDB Atlas, Finnhub, SMTP provider) _before_ editing application environment variables or touching Git history.
2. **Never Commit Secrets to Git:** If a secret is exposed in Git, treat it as compromised immediately—even on private branches.
3. **Audit Immediately:** Review audit logs (`auditlogs` collection, Atlas access logs, cloud provider logs) for unauthorized actions taken during the exposure window.
4. **Assume Hostility:** After rotating authentication secrets, invalidate all active sessions immediately.

---

## 2. Secrets Inventory & Blast Radius

| Secret Key                | Purpose                                                     | Rotation Impact                                                                  | Target Environment                 |
| ------------------------- | ----------------------------------------------------------- | -------------------------------------------------------------------------------- | ---------------------------------- |
| `JWT_ACCESS_SECRET`       | Signs 15-minute user access tokens                          | Invalidates all active access tokens immediately; clients will silent-refresh.   | Server (`.env` / Render / Railway) |
| `CSRF_SECRET`             | Signs double-submit CSRF cookie & header tokens             | Existing CSRF tokens become invalid; browser reloads issue new tokens.           | Server (`.env` / Render / Railway) |
| `HMAC_IP_SECRET`          | Hashes client IP addresses for audit anonymity              | IP hashes change; historical audit logs cannot be cross-referenced with new IPs. | Server (`.env` / Render / Railway) |
| `ADMIN_BOOTSTRAP_KEY`     | Authenticates initial admin bootstrap endpoint              | No impact on existing admins; only affects initial bootstrapping.                | Server (`.env` / Render / Railway) |
| `MONGODB_URI`             | MongoDB Atlas replica set connection string                 | Server cannot query DB if invalid; zero-downtime dual-user rotation required.    | Server (`.env` / Render / Railway) |
| `FINNHUB_API_KEY`         | Third-party live market data quotes                         | Server falls back to cached quotes or simulated provider feed.                   | Server (`.env` / Render / Railway) |
| `SMTP_PASS` / `SMTP_USER` | Email dispatch credentials (password resets, notifications) | Password reset emails temporarily queued or fail until updated.                  | Server (`.env` / Render / Railway) |

---

## 3. Step-by-Step Rotation Procedures

### 3.1. Rotating `JWT_ACCESS_SECRET`

Use this procedure if the access token signing secret is exposed or as part of scheduled 90-day rotation.

1. **Generate a new 256-bit cryptographically secure key:**
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
2. **Update the hosting environment:**
   - In Render/Railway Dashboard: Navigate to **Environment Variables** → Update `JWT_ACCESS_SECRET`.
3. **Trigger zero-downtime rolling restart:**
   - Trigger a deploy/restart of the server process.
4. **Invalidate active sessions (if compromise suspected):**
   - Connect to MongoDB via `mongosh` or application script and revoke all refresh tokens:
     ```javascript
     use tradex;
     db.refreshtokens.updateMany({}, { $set: { isRevoked: true, revokedAt: new Date() } });
     ```
   - This forces all active users to re-authenticate with their credentials.
5. **Verify:**
   - Run production smoke test:
     ```bash
     npm --workspace=server run smoke:prod -- https://api.tradex.example.com
     ```

---

### 3.2. Rotating MongoDB Atlas Credentials (Zero-Downtime Dual-User)

Never change a MongoDB user password in-place during production traffic, as connection pooling will drop in-flight transactions. Follow the dual-user transition pattern:

1. **Create Replacement User in MongoDB Atlas:**
   - Go to **Atlas Console** → **Database Access** → **Add New Database User**.
   - **Authentication Method:** Password (`SCRAM-SHA-256`).
   - **Username:** `tradex_app_v2` (or incremented counter).
   - **Password:** Generate a 32+ character high-entropy password.
   - **Database User Privileges (Least Privilege):**
     - Custom Role or Built-in: `readWrite` on `tradex` database.
     - Specific cluster actions: `serverStatus`, `collStats`.
     - Explicitly restrict from: `dropDatabase`, `dropCollection`, `userAdmin`, `clusterAdmin`.
2. **Update Application Environment Variable:**
   - Update `MONGODB_URI` on Render/Railway with the new `tradex_app_v2` credentials and TLS parameters:
     ```
     mongodb+srv://tradex_app_v2:<NEW_PASSWORD>@<CLUSTER>.mongodb.net/tradex?retryWrites=true&w=majority&tls=true
     ```
3. **Deploy & Validate:**
   - Allow rolling deployment to complete.
   - Inspect logs for `MongoDB connected successfully`.
   - Verify health: `curl -I https://api.tradex.example.com/ready` (returns 200 OK).
4. **Decommission Old User:**
   - Wait 15 minutes to ensure all old connections have drained.
   - Go to **Atlas Console** → **Database Access** → Delete `tradex_app_v1`.

---

### 3.3. Rotating Market Data API Key (`FINNHUB_API_KEY`)

1. **Issue New Key:** Log into Finnhub Dashboard → API Keys → Generate New API Key.
2. **Update Server Environment:** Set `FINNHUB_API_KEY=<new_key>` in the hosting dashboard.
3. **Redeploy API Server:** Restart the API service.
4. **Verify Live Quotes:**
   - Query a quote endpoint:
     ```bash
     curl -s https://api.tradex.example.com/api/v1/market/quote/AAPL | jq
     ```
   - Confirm `source` indicates the active provider and prices match live market.
5. **Revoke Old Key:** In Finnhub Dashboard, revoke the superseded API key.

---

### 3.4. Rotating SMTP Credentials

1. **Provision New App Password / SMTP Credentials:** In your email provider console (e.g. SendGrid, Mailgun, Amazon SES).
2. **Update Application Environment:**
   - Set `SMTP_USER` and `SMTP_PASS` in the hosting environment.
3. **Trigger Rolling Restart.**
4. **Verify Email Dispatch:** Trigger a test password reset from the client UI or via:
   ```bash
   curl -X POST https://api.tradex.example.com/api/v1/auth/forgot-password \
     -H "Content-Type: application/json" \
     -d '{"email":"test@example.com"}'
   ```
5. **Revoke Old Credentials** in the email provider dashboard.

---

## 4. Git History Remediation (If Secret Was Committed)

If a secret was accidentally committed to Git (caught by post-commit scan or external report):

1. **Rotate the secret at the provider immediately** (Step 3).
2. **Do not attempt to commit a "removal" commit**; the secret remains in Git history.
3. **Remove from history using `git-filter-repo`:**
   ```bash
   git filter-repo --replace-text <(echo "leaked_secret_value==>REDACTED")
   ```
4. **Force-push to origin:**
   ```bash
   git push origin --force --all
   git push origin --force --tags
   ```
5. **Notify all project contributors** to re-clone the clean repository.
6. **Invalidate CI/CD artifact caches.**
7. **Record incident summary** in `docs/security-report.md`.
