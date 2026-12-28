# test/

Automated tests (`node --test` over compiled `dist/test/`).

Run: `npm test` from `server/` (compiles first, then runs).

Coverage intent: every rule family detects its misconfiguration, deterministic context
exceptions suppress only the intended case, patch re-verification passes/fails honestly,
audit chain detects tampering, and GitHub URL parsing rejects SSRF/non-GitHub URLs.
New rules, patchers, provider paths, and routes must add tests here before they are "done".
