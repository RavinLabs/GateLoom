# server/

Node 22 + Express + TypeScript backend: deterministic scanner, cross-file correlator,
patch-and-verify loop, optional LLM advisor, run store, and REST API.

## Run
```bash
npm install
npm test     # tsc + node test runner
npm start    # serves API + built web UI on PORT (default 8787)
```
Use `npm run dev` after code changes (compiles first); `npm start` alone does not recompile.

## Contents
- `src/` — application code (see `src/README.md`)
- `test/` — automated tests (see `test/README.md`)

Config via `.env` (see `../.env.example`): `PORT`, optional `LLM_*`, optional `GITHUB_TOKEN`.
The server never executes untrusted code and never requires an API key to run.
