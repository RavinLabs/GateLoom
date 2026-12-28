# patcher/

Deterministic auto-patches plus the closed-loop verifier. A patch is only reported as fixed
after re-parse + re-scan proves: syntax valid, targeted rule cleared, zero new rules triggered.
That proof does **not** claim the app still runs — the UI disclaimer states this.

| File | Responsibility |
|---|---|
| `workflow.ts` | Workflow patchers: permissions block, pull_request_target, script-injection env move, secret build-arg → BuildKit secret |
| `dockerfile.ts` | Dockerfile patchers: remove secret ARG/ENV, chmod 777→755, add non-root USER |
| `compose.ts` | Compose patcher: DB port → loopback binding |
| `verify.ts` | `runPatchAndVerifyLoop`: manual-review rule set, apply, re-scan, regression check, unified diff |
| `index.ts` | Barrel export |

Rules requiring external facts (registry digest, action SHA, architecture change) are
`manual_review` — never fabricated. See `../../docs/ENGINEERING.md`.
