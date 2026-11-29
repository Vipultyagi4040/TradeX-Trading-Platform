# TradeX Demo Account & Staging Governance Policy

## 1. Overview & Educational Scope

TradeX is an educational paper-trading simulator. All accounts, orders, positions, and balances are strictly virtual and simulated. No real currency is accepted, held, or disbursed. Simulated fills are generated within the platform and do not interact with actual stock exchanges or brokerages.

---

## 2. Seeded Demonstration Credentials

For testing and demonstration instances, the platform provides default seeded credentials:

| Account Type             | Email / Username     | Default Password     | Initial Virtual Balance    | Role    |
| ------------------------ | -------------------- | -------------------- | -------------------------- | ------- |
| **Standard Trader**      | `trader@example.com` | `TraderPassword123!` | $100,000.00 USD (Virtual)  | `USER`  |
| **System Administrator** | `admin@tradex.local` | `AdminPass123!`      | $0.00 USD (System Account) | `ADMIN` |

> [!CAUTION]
> In any public staging deployment, the default passwords **must** be changed immediately upon bootstrap or overridden using environment variables during automated deployment. Never use production or personal passwords for demo accounts.

---

## 3. Account Lifecycle & Reset Policies

1. **Self-Service Registration:**
   - Visitors can register new virtual accounts with valid email formats.
   - Initial balances are set to $100,000.00 virtual cash upon successful verification.
2. **Nightly Sandbox Pruning (Optional Staging Automation):**
   - In shared public demo environments, automated staging cleanup jobs may reset user balances and clear trade histories every Sunday at 00:00 UTC to maintain database performance.
3. **Admin Immutability & Safety Constraints:**
   - The platform prevents self-demotion or demotion of the final active administrator (`400 LAST_ADMIN_CANNOT_BE_DEMOTED`).
   - Admin account deletion or deactivation requires independent administrative confirmation.

---

## 4. Anti-Abuse & Rate Limiting Controls

To safeguard public demo infrastructure against denial-of-service and automated bot spam:

1. **Authentication Throttling:** Maximum 5 failed login attempts per IP per 15-minute window before exponential lockout.
2. **Registration Throttling:** Strict rate limits on account creation (max 5 registrations per IP per hour).
3. **Registration Kill-Switch:** Administrators can toggle the system setting `registrationEnabled = false` via the Admin Dashboard if spam registrations are detected.
4. **Order Sizing Guardrails:** Maximum order size is capped at $1,000,000.00 virtual USD per transaction to prevent balance integer overflow attempts.

---

## 5. Security & Privacy Notice for Demo Users

- **Do Not Submit Real Personal Information:** Do not use real passwords or submit sensitive personal data.
- **Audit Trails:** All simulated actions (order submissions, profile updates, administrative modifications) are logged with client IP hashes (`HMAC-SHA256`) for security analysis.
- **Reporting Security Issues:** If a security vulnerability is identified on the demo environment, report it immediately to `security@tradex.local` following [SECURITY.md](../SECURITY.md).
