# scanner/

Deterministic security/misconfiguration rules with exact line citations. This folder is the
source of truth for pass/fail — the LLM never overrides it.

| File | Responsibility |
|---|---|
| `shared.ts` | File-kind detection, line/snippet helpers, YAML pair lookup |
| `workflow.ts` | GitHub Actions rules GH-001…GH-006 (permissions, pull_request_target, injection, unpinned actions, secret build-args) |
| `dockerfile.ts` | Dockerfile rules DF-001…DF-006 (root user, unpinned image, secret ARG/ENV, ADD URL, HEALTHCHECK, chmod 777) |
| `compose.ts` | Compose rules DC-001…DC-006 incl. deterministic localhost-dev context exception |
| `index.ts` | `scanFile()` dispatch by kind + barrel exports |

Adding a rule: add it to exactly one kind file, give it a stable rule ID, exact line via
`LineCounter`/line scan, remediation hint, and a test in `../../test/`.
