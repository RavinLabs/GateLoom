# Contributing to Gateloom

Thanks for your interest in improving Gateloom. Keep changes small, honest, and verified with tests.

## Local Development (No Docker Required)

```bash
# Backend (TypeScript / Express / YAML AST scanner)
cd server
npm install
npm test          # Compiles TypeScript and runs node --test suite
npm start         # Serves API + built web UI at http://localhost:8787

# Frontend (React 18 / Vite / React Flow)
cd ../web
npm install
npm test          # Runs Vitest unit and component suite
npm run build     # Runs tsc --noEmit && vite build
```

## Updating Third-Party Notices

Whenever you add, remove, or upgrade any dependency in `server/package.json`, `web/package.json`, `desktop/package.json`, or `site/package.json`, regenerate `THIRD_PARTY_NOTICES.md` from actual installed packages:

```bash
node scripts/generate-third-party-notices.mjs
```

## Engineering Expectations

1. **Deterministic core first:** Keep security detection, line numbers (`yaml` `LineCounter`), context exceptions, and patch verification deterministic. Optional LLM features remain advisory only.
2. **Never fabricate values:** Do not invent Docker image `@sha256` digests, GitHub Action commit SHAs, test results, or benchmark numbers.
3. **Verify before pushing:** Run `cd server && npm test`, `cd web && npm test && npm run build`, and `cd desktop && npm test` (when touching desktop) after changes.
4. **Keep secrets out of git:** Never commit `.env`, API keys, tokens, `node_modules/`, `dist/`, or `data/`.
