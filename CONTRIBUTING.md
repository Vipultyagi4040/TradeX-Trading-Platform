# Contributing to TradeX

1. Read [PRD.md](PRD.md) and the ADRs in `docs/adr/`.
2. Language is **plain JavaScript (ES2022+)**: ESM `.js` on server/shared, React Vite `.jsx`/`.js` on client. No TypeScript.
3. Never commit secrets or `.env` files. Pre-commit hooks run `lint-staged` (ESLint + Prettier) and `gitleaks protect --staged`.
4. Before opening a PR, ensure:
   - `npm run lint` passes
   - `npm run format:check` passes
   - `npm test` passes
   - `npm run build` succeeds
