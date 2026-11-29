# Phase 1: Assumptions Check, PRD Alignment & Open Decisions

- **Date:** 2026-11-25
- **PRD Source:** [PRD.md](../../PRD.md)

## 1. Assumptions Review (Section 1.1: A1–A9)

| #   | PRD Assumption                | Phase 1 Status / Resolution                                                                                                                                                                                                                                        |
| --- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A1  | Language                      | **OVERRIDDEN to Plain JavaScript (ES2022+)**: Node.js ESM (`"type": "module"`, `.js`) on backend/shared; React + Vite (`.jsx`/`.js`) on frontend. Compensated with Zod `.strict()` validation at all boundaries, JSDoc, strict ESLint, and thorough Jest coverage. |
| A2  | Base currency & starting cash | Confirmed: **USD**, default `100000.00` (admin-configurable in `settings`).                                                                                                                                                                                        |
| A3  | Whole shares only             | Confirmed: integer quantities `1..1,000,000` in MVP (no fractional shares).                                                                                                                                                                                        |
| A4  | Jest everywhere               | Confirmed: Jest on `server` (ESM) and `client` (`jest-environment-jsdom` + Babel + React Testing Library).                                                                                                                                                         |
| A5  | Market data provider          | **MockProvider default** confirmed; real adapter selection is an **OPEN DECISION** before Phase 5.                                                                                                                                                                 |
| A6  | Market hours                  | Confirmed: provider market status for real data; simulated Mon–Fri 09:30–16:00 `America/New_York` (configurable override in admin settings / env for testing/demos).                                                                                               |
| A7  | MongoDB replica set           | Confirmed: single-node replica set (`rs0`) via Docker for dev/test; MongoDB Atlas replica set in prod.                                                                                                                                                             |
| A8  | Email delivery                | Confirmed: SMTP/transactional provider in prod; local mail catcher (e.g., Mailpit) in dev. (`REQUIRE_EMAIL_VERIFICATION` default to be confirmed.)                                                                                                                 |
| A9  | Commission                    | Confirmed: defaults to `0.00`, admin-configurable.                                                                                                                                                                                                                 |

## 2. PRD Contradictions & Minor Cleanups Identified

1. **Cookie prefix vs path (Section 10.1 vs Section 35):** `__Host-` requires `Path=/`, whereas Section 10.1 initially showed `Path=/api/v1/auth`. Tracked in [ADR-003](adr/ADR-003-auth-tokens-and-cookie-topology.md) to finalize with hosting topology before Phase 4.
2. **Section cross-reference typos in PRD:**
   - Section 21.1 Rate limits references `20.6.1` for Socket events → actual section is `10.6.1`.
   - Section 30 Phase 13 references `Section 18 quality gates` → actual checklist is `Section 35`.
3. **File extensions & TS references:** Updated in `PRD.md` to reflect plain JavaScript (`.js`/`.jsx`, no `tsconfig.json`, `ts-jest`, or `tsc --noEmit`).

## 3. Open Decisions (Must Be Confirmed Before Target Phase)

| ID   | Decision                                | Needed Before | Options                                                                                                                                                                                                                                                                          |
| ---- | --------------------------------------- | ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| OD-1 | **Hosting & cookie topology** (ADR-003) | **Phase 4**   | **A:** Vercel rewrite proxy `/api/*` → Render/Railway (`__Host-tx_rt`, `Path=/`, `SameSite=Strict`) · **B:** Shared parent domain `app.<domain>` + `api.<domain>` (`__Secure-tx_rt`, `Path=/api/v1/auth`, `SameSite=Strict`, `Domain=.<domain>`).                                |
| OD-2 | **Real market-data provider** (ADR-005) | **Phase 5**   | **Mock only (`MockProvider`)** (default) vs adding one real adapter (Finnhub / Twelve Data / Alpha Vantage) with API key & ToS attribution.                                                                                                                                      |
| OD-3 | **Phase 2 repo choices**                | **Phase 2**   | (a) Include `packages/shared` npm workspace for shared Zod schemas; (b) `gitleaks` fail-closed pre-commit hook (local install required); (c) Mailpit in `docker-compose.yml` & `REQUIRE_EMAIL_VERIFICATION` default (`false` vs `true`); (d) Admin 5-min re-auth in Phase 9 MVP. |

## 4. Phase 1 Checklist (Section 30 & 35 Alignment)

- [x] Full PRD reviewed start to finish and renamed to `PRD.md` with JS override applied.
- [x] Assumptions A1–A9 reviewed and documented.
- [x] `ADR-001` through `ADR-005` authored.
- [x] `docs/threat-model.md` (STRIDE) drafted.
- [x] `docs/api/openapi-skeleton.md` drafted from Section 18.
- [x] Open decisions explicitly tracked (not silently decided).
