# scripts/

Repository maintenance scripts (Node, no shell-specific syntax — runs on Windows and Linux).

| File | Purpose |
|---|---|
| `generate-third-party-notices.mjs` | Regenerates `../THIRD_PARTY_NOTICES.md` from installed `package.json` metadata in `server/` and `web/`. Never fabricates versions, licenses, or URLs. |
| `e2e-playwright.py` | Headless Chromium Playwright E2E smoke test against a live GateLoom URL (verifies `X-Request-Id`, foreign-origin `403`, Composer `GitHub ↔ Local` toggle, lazy-loaded Settings view, zero console/page errors). |

Run: `node scripts/generate-third-party-notices.mjs` from the repo root, then commit the
updated notices file. Run it whenever dependencies change.
