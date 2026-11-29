# Security Policy

The TradeX engineering team is committed to maintaining the highest security and data integrity standards for the TradeX platform. This policy outlines our vulnerability disclosure process, response timelines, supported versions, and security practices.

---

## 1. Supported Versions

Only the current primary branch and latest tagged releases receive security patches.

| Version / Branch | Supported          | Security Maintenance                              |
| ---------------- | ------------------ | ------------------------------------------------- |
| `main` (v1.0.x)  | :white_check_mark: | Full Active Support (patches, dependency updates) |
| `< 1.0.0`        | :x:                | End of Life                                       |

---

## 2. Reporting a Vulnerability

If you discover a security vulnerability or suspect a security flaw in TradeX, please report it privately and responsibly **without** opening a public GitHub issue, pull request, or discussion.

### 2.1. Contact Information

- **Email:** `security@tradex.local` _(replace with maintainer email prior to production deployment)_
- **Subject Line:** `[Vulnerability Report] <Brief Title or Affected Endpoint>`

### 2.2. What to Include in Your Report

To help us triage and resolve the issue quickly, please provide:

1. **Description:** Clear summary of the vulnerability and its potential impact.
2. **Affected Components:** Specific API route, client component, database query, or configuration file.
3. **Reproduction Steps:** Step-by-step instructions or minimal Proof-of-Concept (PoC) payload.
4. **Environment:** Details on browsers, Node.js version, or tools used to test.
5. **Mitigation Suggestion:** Any recommended fix or compensating control (optional).

---

## 3. Vulnerability Handling SLA

We commit to the following response timeline for all reported security vulnerabilities:

| Milestone                              | Target Response Time                                                |
| -------------------------------------- | ------------------------------------------------------------------- |
| **Initial Acknowledgment**             | Within 24 hours                                                     |
| **Severity Assessment & Triage**       | Within 72 hours                                                     |
| **Remediation & Patch Deployment**     | Within 7 business days (Sev-1 / Critical) to 14 days (Sev-2 / High) |
| **Public Advisory / CVE Coordination** | Following deployment of the verified patch                          |

---

## 4. Scope & Safe Harbor

### 4.1. In-Scope Targets

- API authentication and session lifecycle (`/api/v1/auth/*`, refresh token rotation).
- Authorization, Role-Based Access Control (RBAC), and IDOR vulnerabilities.
- Financial transaction integrity, race conditions, double-spending, and balance invariants.
- Server-side injection (NoSQL injection, prototype pollution, command injection).
- Cross-Site Scripting (XSS), Cross-Site Request Forgery (CSRF), and open redirects.
- Insecure storage or leakage of secrets, keys, and credentials.

### 4.2. Out-of-Scope Targets

- Volumetric Denial of Service (DoS/DDoS) attacks against hosting providers.
- Social engineering, phishing, or physical attacks against maintainers.
- Automated scanner reports without a verifiable proof of exploitability.
- Vulnerabilities affecting unsupported dependencies where no functional exploit path exists in the application.

### 4.3. Safe Harbor Commitment

If you act in good faith and adhere to responsible disclosure principles (giving us reasonable time to remediate before public disclosure and avoiding damage to users or data integrity), we will not pursue legal action against you.

---

## 5. Built-in Security Architecture & Defenses

TradeX employs defense-in-depth principles across all platform layers:

1. **Authentication & Session Tokens:**
   - 15-minute short-lived JWT access tokens kept strictly in-memory on the client (never written to `localStorage` or `sessionStorage`).
   - 7-day cryptographically secure refresh tokens stored in HTTP-only, `SameSite=Strict`, `Secure` cookies with `__Host-` prefixing on production root domains.
   - Refresh token rotation with automatic family revocation upon reuse detection.
2. **Strict Body Parsing & Transport Safety:**
   - Global 10 KB body limit (`express.json({ limit: '10kb' })`) compensating for algorithmic regex complexity in schemas.
   - Comprehensive input validation using Zod `.strict()` schemas rejecting extraneous or prototype-polluting keys.
3. **Financial Precision & ACID Concurrency:**
   - Native BSON `Decimal128` types in MongoDB paired with `decimal.js` for zero floating-point drift.
   - Multi-document ACID transactions with optimistic locking on all order execution, reservation, and ledger operations.
4. **Defense-in-Depth HTTP Headers:**
   - Helmet-enforced Content Security Policy (CSP), `X-Content-Type-Options: nosniff`, and HTTP Strict Transport Security (HSTS).
   - Strict CORS origin allow-lists matching validated host topologies.
5. **Secret Rotation Procedure:**
   - For compromised credentials, follow the mandatory procedures in [docs/runbooks/secret-rotation.md](docs/runbooks/secret-rotation.md).
