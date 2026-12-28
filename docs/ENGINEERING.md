# Engineering Standards

These rules apply to every file in this repo. A change that violates them does not get committed.

## 1. File size & responsibility
- **Hard ceiling: ≤ 1,000 lines per source file** (aim for ≤ 250 lines when introducing new single-purpose modules).
- One responsibility per file, one responsibility per folder. If a file needs "and" to describe it, split it.
- Entry points (`main.tsx`, `index.ts`) stay tiny: wiring only, no logic.
- **Web bundle budget:** heavy routes/views (`ComposerPanel`, `BlastRadiusGraph`, `SettingsPanel`, `McpPanel`) are lazy-loaded via `React.lazy()` + `Suspense` with `manualChunks` in `vite.config.ts` so the initial `index` chunk stays well below `500 kB`.

## 2. Folder tree
- Every folder has a `README.md`: purpose, what belongs here, what does not, and local rules.
- Backend: `src/scanner/` (rules per file kind), `src/patcher/` (patchers + verifier),
  `src/graph/` (cross-file chains + blast-radius graph), flat single-purpose modules at `src/` root.
- Frontend: `web/src/components/` (one component per file), `App.tsx` is the shell only.
- `index.ts` barrel files only re-export; they contain no logic.

## 3. TypeScript / Node
- ESM everywhere (`"type": "module"`); relative imports use `.js` suffix (NodeNext style).
- Strict typing; no `any` without a comment explaining why narrowing is infeasible.
- Deterministic code is the source of truth. LLM output is validated before use and can never
  silently override deterministic findings.
- Config comes from environment variables resolved in one place; no hardcoded tunables deep in logic.

## 4. Errors & honesty
- Failures are explicit and typed where practical; no silent catch-and-continue on security-relevant paths.
- Claims in README/UI must match code behavior exactly (e.g. "retry" only if a retry loop exists;
  "verified" only means syntax + rule cleared + no regressions — stated in the disclaimer).
- Never fabricate external facts (commit SHAs, image digests, benchmark numbers). Unsure → `manual_review`/docs note.

## 5. Tests & commits
- Every rule family, patch path, and API route gets a test before it is called done.
- Milestone gate: `npm run build` (server + web) and `npm test` green, then commit to `main`, then push.
- **Remote:** `https://github.com/RavinLabs/GateLoom.git` (branch `main`) — every verified change ends with commit + push there. External reference checkouts outside this repo are read-only and never committed to.
- **`.gitignore` is law:** `node_modules/`, `dist/`, `data/`, `.env`, logs are never committed; verify with `git status` before every commit.
- Commit messages: imperative, scoped (`feat:`, `fix:`, `refactor:`, `docs:`).

## 6. Dependencies
- Prefer maintained libraries over hand-rolling when they delete real complexity; disclose every
  dependency in the root README. No copied code from other projects — read patterns, write fresh code.
