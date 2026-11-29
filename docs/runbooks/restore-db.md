# Runbook: Database Provisioning, Backup & Restore Drill

- **System:** TradeX MongoDB Database Infrastructure
- **Hosting:** MongoDB Atlas (Replica Set, M10+ recommended for production)
- **Document Version:** 1.0 (Phase 14)
- **Last Updated:** 2026-11-25

---

## 1. Atlas Provisioning & Security Baseline

### 1.1 Replica Set Requirement (PRD Section 17 & 20)

TradeX financial transactions, reservation releases, and atomic order state transitions strictly rely on MongoDB multi-document transactions (`session.withTransaction` via `runInTransaction`). Standalone MongoDB instances are prohibited. All environments (dev, test, staging, prod) must connect to replica sets.

### 1.2 Dedicated Least-Privilege App User

Do not use Atlas admin credentials for application runtime connections.

1. Create a dedicated database user: `tradex_app`.
2. Grant built-in role: `readWrite` strictly on database `tradex_prod`.
3. Do not grant `atlasAdmin`, `dbAdminAnyDatabase`, or cluster management roles.
4. Connection string template:
   ```text
   mongodb+srv://tradex_app:<STRONG_GENERATED_PASSWORD>@cluster0.xxxxx.mongodb.net/tradex_prod?retryWrites=true&w=majority&tls=true
   ```

### 1.3 Network Access Policy & TLS

1. **Network Access List:** Restrict inbound traffic strictly to host egress IPs (Render/Railway static outbound IPs) or VPC Peering / AWS PrivateLink if available on enterprise tier.
2. **TLS:** TLS 1.3 is enforced by Atlas by default; unencrypted connections are rejected.

---

## 2. Backup Strategy & Objectives

- **Continuous Cloud Backups:** Enabled with Point-in-Time Recovery (PITR) with a 7-day minimum retention window.
- **Snapshot Frequency:** Continuous oplog tailing + daily automated full cluster snapshots (retained 30 days).
- **Recovery Point Objective (RPO):** `<= 5 minutes` (achieved via PITR oplog rewind).
- **Recovery Time Objective (RTO):** `<= 30 minutes` (automated restore to isolated target cluster/database).

---

## 3. Restore Drill Procedure (Step-by-Step)

A restore drill must be executed periodically or prior to major database migrations to verify snapshot integrity and disaster recovery readiness.

### Step 1: Trigger Restore to Verification Target

1. Open **Atlas Console -> Deployment -> Database -> Backup**.
2. Select the latest hourly PITR checkpoint.
3. Click **Restore -> Point-in-Time**.
4. Choose **Restore to a New Cluster** or **Restore to Database**:
   - Verification Target Name: `tradex_restore_drill`
5. Click **Begin Restore** and record the timestamp $T_{start}$.

### Step 2: Validate Connection & Schema Index Synchronization

Once the verification database is live, configure connection to `tradex_restore_drill`:

```bash
# Test connectivity and synchronize schema indexes
export MONGODB_URI="mongodb+srv://tradex_app:<PW>@cluster0.xxxxx.mongodb.net/tradex_restore_drill?retryWrites=true&w=majority&tls=true"
npm --workspace=server run db:sync
```

Expected output:

```text
Synchronizing Mongoose schema indexes...
Index sync complete for all models: User, RefreshToken, PasswordReset, Stock, Watchlist, Order, Holding, Trade, Transaction, Portfolio, AuditLog, Setting
```

### Step 3: Execute Ledger Financial Reconciliation

Execute the automated ledger reconciliation job across all restored accounts:

```bash
# Verify financial invariant: portfolios.cash === sum(transactions.amount)
node -e "
  import { connectDb, disconnectDb } from './server/src/config/db.js';
  import { runReconciliation } from './server/src/jobs/reconciliation.job.js';
  await connectDb(process.env.MONGODB_URI);
  const result = await runReconciliation();
  console.log('Reconciliation result:', result);
  await disconnectDb();
  process.exit(result.ok ? 0 : 1);
"
```

Expected result:

```text
Reconciliation result: { checked: <N>, mismatches: [], ok: true }
```

### Step 4: Record Drill Metrics in Incident Log

Record the drill execution in team logs:

- Date of drill: `YYYY-MM-DD`
- Snapshot timestamp restored: `YYYY-MM-DD HH:MM:SS UTC`
- Elapsed restore duration: `X minutes` (must be `<= 30 min`)
- Accounts checked: `<N>`
- Ledger discrepancies: `0`
- Drill conclusion: **SUCCESS - BACKUP INTEGRITY VERIFIED**

### Step 5: Teardown Drill Target

Drop or decommission `tradex_restore_drill` to avoid storage overhead.
