# e2e/

Black-box tests that spawn the **built binaries** exactly as users run them:
- `cli.e2e.test` — `gateloom scan <temp workspace> --json` (exit codes, JSON shape, history), isolated HOME/cwd.
- `server.e2e.test` — boot `dist/src/index.js` on a test port, drive the real HTTP API (scan → diff → audit), shut down cleanly.

Run: `npm test` from `server/` (the test script compiles first, so `dist/` is always fresh).
Keep e2e tests few and high-value: one happy path per surface plus its documented exit-code contract.
