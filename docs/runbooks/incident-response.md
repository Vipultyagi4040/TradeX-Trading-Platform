# Runbook: Security & Operational Incident Response

This runbook defines the incident response process, severity tiers, command protocols, and containment procedures for operational and security incidents on the TradeX platform.

---

## 1. Incident Severity Matrix

| Severity             | Definition                                                                                                     | Target Triage | Target Containment | Examples                                                                                              |
| -------------------- | -------------------------------------------------------------------------------------------------------------- | ------------- | ------------------ | ----------------------------------------------------------------------------------------------------- |
| **Sev-1 (Critical)** | Financial invariant failure, database corruption, active unauthorized balance manipulation, mass data breach.  | < 15 min      | < 1 hour           | Double-spending exploit, negative balance invariant violation, unauthenticated admin elevation.       |
| **Sev-2 (Major)**    | Active session hijacking, auth bypass, persistent service degradation (>50% requests failing), leaked secret.  | < 30 min      | < 2 hours          | Refresh token reuse loop bug, mass DDoS overwhelming rate limiters, leaked JWT secret in public repo. |
| **Sev-3 (Moderate)** | Third-party provider outage, websocket disconnect storm, non-critical background job failure, minor route bug. | < 2 hours     | < 8 hours          | Finnhub API outage, limit order matcher job crash, email delivery failure for password reset.         |
| **Sev-4 (Low)**      | Minor UI cosmetic glitch, documentation error, accessibility defect, non-exploitable edge-case bug.            | < 24 hours    | Next sprint        | Tooltip misalignment, dark mode color contrast in non-critical chart legend.                          |

---

## 2. Incident Response Lifecycle

```mermaid
flowchart LR
    Detect[1. Detect & Triage] --> Contain[2. Containment]
    Contain --> Eradicate[3. Eradicate & Patch]
    Eradicate --> Recover[4. Recover & Verify]
    Recover --> Review[5. Post-Incident Review]
```

### Phase 1: Detection & Triage

1. **Identify the Trigger:** Sentry alert, user report, automated smoke test failure (`npm run smoke:prod`), or unexpected ledger reconciliation mismatch.
2. **Assign Incident Roles:**
   - **Incident Commander (IC):** Drives mitigation, coordinates tasks, logs timeline.
   - **Technical Lead:** Inspects logs, diagnoses root cause, authors emergency fix.
   - **Communications Lead:** Communicates status to users/stakeholders.
3. **Collect Evidence:**
   - Inspect server logs using correlation `requestId`.
   - Query `auditlogs` collection for administrative or abnormal user mutations.
   - Check MongoDB Atlas metrics (connections, CPU, write conflicts).

---

## 3. Emergency Playbooks

### Playbook A: Financial Invariant or Ledger Discrepancy (Sev-1)

**Symptoms:** Negative user cash balance, mismatch between trade allocations and portfolio cash, or user reporting balance anomaly.

1. **Halt Trading Operations:**
   - Log into Admin Dashboard → **Stock Management** → Toggle `isTradable = false` for affected tickers.
   - Or execute immediate DB command to halt trading globally:
     ```javascript
     use tradex;
     db.stocks.updateMany({}, { $set: { isTradable: false } });
     ```
2. **Run Ledger Reconciliation Audit:**
   ```bash
   npm --workspace=server run reconcile
   ```
   - The script iterates all user accounts, computes:
     $$\text{Expected Cash} = \text{Starting Balance} + \sum \text{Credits} - \sum \text{Debits} - \sum \text{Active Reservations}$$
   - Identifies any discrepancy between `Portfolio.cashBalance` and double-entry `transactions` ledger.
3. **Freeze Affected Accounts:**
   ```javascript
   use tradex;
   db.users.updateOne({ _id: ObjectId("<AFFECTED_USER_ID>") }, { $set: { status: "SUSPENDED" } });
   ```
4. **Identify & Patch Root Cause:**
   - Verify transaction isolation level in `server/src/services/trading.service.js`.
   - Ensure all balance modifications use `$inc` with optimistic concurrency or MongoDB session transactions.
5. **Post-Correction Restoration:**
   - Re-enable trading once reconciliation reports 0 discrepancies:
     ```javascript
     use tradex;
     db.stocks.updateMany({ isTradable: false }, { $set: { isTradable: true } });
     ```

---

### Playbook B: Compromised Authentication / Token Breach (Sev-2)

**Symptoms:** Unexpected token reuse events logged, mass password reset attempts, or reported unauthorized trades.

1. **Invalidate Active Refresh Tokens:**
   ```javascript
   use tradex;
   db.refreshtokens.updateMany({}, { $set: { isRevoked: true, revokedAt: new Date() } });
   ```
2. **Rotate `JWT_ACCESS_SECRET`:**
   - Follow [Secret Rotation Runbook](secret-rotation.md#31-rotating-jwt_access_secret).
   - This immediately rejects any stolen access token across all endpoints.
3. **Temporarily Disable New Registrations (if bot spam suspected):**
   - In Admin Dashboard → System Settings → Toggle `Registration Enabled = false`.
4. **Audit Targeted Accounts:**
   - Query `auditlogs` for `action: "AUTH_LOGIN"` or `action: "ORDER_PLACE"` within the breach window:
     ```javascript
     use tradex;
     db.auditlogs.find({ createdAt: { $gte: ISODate("<BREACH_START_ISO>") } }).sort({ createdAt: -1 });
     ```

---

### Playbook C: Market Data Provider Outage (Sev-3)

**Symptoms:** Finnhub returning HTTP 429 (Rate Limit Exceeded) or HTTP 5xx errors; stale market quotes on UI.

1. **Verify Provider Status:**
   - Check Finnhub status dashboard.
   - Run manual probe: `curl -H "X-Finnhub-Token: $FINNHUB_API_KEY" https://finnhub.io/api/v1/quote?symbol=AAPL`.
2. **Activate Provider Fallback:**
   - Update server environment `MARKET_DATA_PROVIDER=mock`.
   - Restart the server process. The built-in `MockProvider` generates realistic random-walk quotes based on cached closing prices without disrupting trading.
3. **Restore Live Feed:**
   - Once Finnhub recovers, reset `MARKET_DATA_PROVIDER=finnhub` and restart.

---

### Playbook D: Denial of Service / Traffic Spike (Sev-2 / Sev-3)

**Symptoms:** HTTP 429 errors for legitimate users, API latency > 3000ms, CPU utilization > 90%.

1. **Verify Rate Limiting:**
   - Confirm `express-rate-limit` is actively enforcing global (100 req/min) and auth (5 req/15 min) windows.
   - Ensure `trust proxy` is accurately configured for the hosting reverse proxy.
2. **Block Offending IP Addresses:**
   - In Render/Railway or Cloudflare WAF: Add offending IP ranges to the firewall drop rule.
3. **Scale Capacity:**
   - Temporarily scale API service memory/instances in the hosting console.

---

## 4. Post-Incident Review (PIR) Checklist

Within 48 hours of resolving any Sev-1 or Sev-2 incident:

- [ ] Construct comprehensive chronological timeline with timestamps.
- [ ] Determine root cause using the "5 Whys" methodology.
- [ ] Quantify impact (affected user accounts, transaction volume, duration).
- [ ] Verify ledger integrity with `npm run reconcile`.
- [ ] Create preventive engineering tickets with assigned owners and deadlines.
- [ ] Document findings in `docs/security-report.md`.
