# ADR-001: Modular Monolith Architecture & Plain JavaScript (ES2022+) with ESM

- **Status:** Accepted
- **Date:** 2026-11-25
- **Deciders:** Project Owner, Lead Architect

## Context

TradeX requires a full-stack MERN paper-trading platform with strict financial correctness, RBAC, real-time Socket.IO updates, background jobs (limit-order matching, expiry, reconciliation), and high testability.

Two key architectural choices apply at the foundation:

1. **Service topology:** Microservices vs. Modular Monolith.
2. **Language:** PRD v1.0 initially drafted TypeScript (`A1`), which has been explicitly overridden to **plain JavaScript (ES2022+)** across backend and frontend.

## Decision

1. **Modular Monolith Backend (`server/`) + Separate React SPA (`client/`) + Optional Shared Package (`packages/shared/`):**
   - Express REST API and Socket.IO run in a single Node.js process (`server/`), organized into strict layers: `routes/v1` → `middlewares` → `controllers` → `services` → `repositories` → `models`.
   - Background jobs (`limitOrderMatcher`, `orderExpirer`, `quoteRefresher`, `tokenCleanup`, `reconciliation`) use MongoDB-level atomic claiming (`executionLock`) so horizontal scaling later does not cause duplicate execution.
   - Frontend (`client/`) is a React 18+ SPA built with Vite, Tailwind CSS, React Router, Redux Toolkit + RTK Query (using Axios as baseQuery for single-flight token refresh), React Hook Form + Zod, Lightweight Charts, Recharts, and `socket.io-client`.

2. **Plain JavaScript (ES2022+) with ES Modules:**
   - **No TypeScript anywhere:** no `.ts`/`.tsx` files, no `tsconfig.json`, no `ts-jest`, no `tsc --noEmit` CI step.
   - **Backend (`server/` & `packages/shared/`):** Node.js LTS with `"type": "module"` in `package.json`, `.js` files only.
   - **Frontend (`client/`):** React with Vite using `.jsx` / `.js` files.
   - **Compensating Controls (replacing static types):**
     - **Zod validation at every boundary:** request `body`, `query`, `params`, environment variables at startup, and external market-data provider responses. All request schemas use `.strict()` to reject unknown keys (mass-assignment defense).
     - **JSDoc annotations:** required on key domain functions, services, repositories, and especially trading, portfolio, auth, and money utilities (`utils/money.js`).
     - **Strict ESLint rules:** ESLint flat config with `eslint-plugin-security`, `eslint-plugin-react`, `eslint-plugin-react-hooks`, `eslint-plugin-jsx-a11y`, `complexity <= 15`, `no-unused-vars`, and `react/no-danger: error`.
     - **Thorough automated testing with Jest:** ESM-compatible Jest (`--experimental-vm-modules` / Babel) on server and Jest + `jest-environment-jsdom` + Babel + React Testing Library on client, enforcing ≥ 90% line / ≥ 85% branch coverage on critical modules.

## Consequences

- **Positive:** Faster onboarding and zero TypeScript compilation overhead; runtime boundary validation with Zod protects against malformed external inputs (which static types alone cannot catch); clean module boundaries preserve a future extraction path if a service ever needs independent scaling.
- **Negative / Risks:** No compile-time type checking for internal function calls or refactors.
- **Mitigations:** Strict JSDoc contracts, `.strict()` Zod schemas at all boundaries, shared Zod schemas where applicable, ESLint rules, and ≥ 90% line coverage on critical financial/auth paths.
