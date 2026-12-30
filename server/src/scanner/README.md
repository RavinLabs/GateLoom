# scanner/

Deterministic security/misconfiguration rules with exact line citations. This folder is the
source of truth for pass/fail — the LLM never overrides it.

| File | Responsibility |
|---|---|
| `shared.ts` | File-kind detection (delegates to `categories.ts`), line/snippet helpers, YAML pair lookup |
| `categories.ts` | Canonical 8-category universal classifier (`ci_cd`, `containers`, `kubernetes`, `iac`, `serverless`, `supply_chain`, `secrets_headers`, `governance`) |
| `workflow.ts` | GitHub Actions rules GH-001…GH-006 (permissions, pull_request_target, injection, unpinned actions, secret build-args) |
| `dockerfile.ts` | Dockerfile rules DF-001…DF-006 (root user, unpinned image, secret ARG/ENV, ADD URL, HEALTHCHECK, chmod 777) |
| `compose.ts` | Compose rules DC-001…DC-006 incl. deterministic localhost-dev context exception |
| `universal.ts` | Deterministic rules for Kubernetes (`K8S-*`), IaC/Terraform (`IAC-*`), Serverless (`SRV-*`), Supply Chain (`PKG-*`, skipping `PKG-001` on lockfiles), Secrets/Headers (`SEC-*`), Governance (`GOV-*`), and Multi-CI (`CI-*`) |
| `osvAudit.ts` | Real OSV.dev batch CVE auditor across 6 lockfiles (`package-lock.json`, `pnpm-lock.yaml`, `yarn.lock`, `requirements.txt`, `go.sum`, `Cargo.lock` — paginated up to `500` packages, offline-safe fallback) |
| `appSecurityCode.ts` | Fast static checks on framework configs & security-critical code (`APP-TLS-DISABLED`, `APP-CORS-WILDCARD`, `APP-EVAL`, `APP-HTML-INJECTION`, redacted `APP-SECRET-LITERAL`) + repo posture findings (`GOV-NO-CI`, `GOV-NO-CODEOWNERS`) |
| `repoPosture.ts` | Read-only GitHub API posture helper (branch protection, required status checks, Dependabot alerts, secret scanning) |
| `sarif.ts` | Valid SARIF 2.1.0 exporter for GitHub Security → Code Scanning (`gateloom export sarif`) |
| `index.ts` | `scanFile()` dispatch by kind + barrel exports |

Adding a rule: add it to exactly one kind file, give it a stable rule ID, exact line via
`LineCounter`/line scan, remediation hint, and a test in `../../test/`.
