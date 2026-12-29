# Universal 8-Category Scanner Engine

GateLoom scans configuration and security files **in memory** (zero repository cloning, zero permanent source-code storage) across **8 categories**, up to **20 prioritized files per scan** (both GitHub App / public URL via `server/src/github.ts` and local CLI/Desktop via `server/src/cli/collect.ts`).

> Source of truth:
> - Classifier: [`server/src/scanner/categories.ts`](../server/src/scanner/categories.ts)
> - Core CI/Docker/Compose scanners: [`server/src/scanner/workflow.ts`](../server/src/scanner/workflow.ts), [`dockerfile.ts`](../server/src/scanner/dockerfile.ts), [`compose.ts`](../server/src/scanner/compose.ts)
> - Universal rules: [`server/src/scanner/universal.ts`](../server/src/scanner/universal.ts)
> - Dispatch: [`server/src/scanner/index.ts`](../server/src/scanner/index.ts)

---

## 1. Categories & File Matchers

| Category | `FileKind` | Matched Files |
|---|---|---|
| **CI/CD Pipelines** | `workflow`, `ci_config` | `.github/workflows/*.{yml,yaml}`, `.gitlab-ci.yml`, `azure-pipelines.yml`, `Jenkinsfile`, `bitbucket-pipelines.yml`, `.circleci/config.yml` |
| **Containers & Compose** | `dockerfile`, `compose` | `Dockerfile`, `Dockerfile.*`, `*.dockerfile`, `Containerfile`, `*compose*.{yml,yaml}` |
| **Kubernetes & Helm** | `kubernetes` | `k8s/**/*.{yml,yaml}`, `kubernetes/**/*.{yml,yaml}`, `manifests/**/*.{yml,yaml}`, `helm/**/*.{yml,yaml}`, `Chart.yaml`, `kustomization.{yml,yaml}` |
| **Infrastructure as Code** | `iac` | `*.tf`, `*.tfvars`, `*.bicep`, `Pulumi.yaml`, `template.{yml,yaml}` |
| **Serverless & Edge** | `serverless` | `serverless.{yml,yaml}`, `vercel.json`, `netlify.toml`, `wrangler.toml`, `fly.toml`, `render.yaml`, `app.yaml` |
| **Package & Supply Chain** | `supply_chain` | `package.json`, `pyproject.toml`, `requirements.txt`, `go.mod`, `Cargo.toml`, `pom.xml`, `Gemfile`, `composer.json` |
| **Secrets & Headers** | `secrets_headers` | `.env.example`, `nginx.conf`, `Caddyfile`, `traefik*.{yml,yaml}` |
| **Repo Governance** | `governance` | `SECURITY.md`, `CODEOWNERS`, `.github/dependabot.{yml,yaml}`, `.pre-commit-config.yaml`, `tsconfig.json` |

---

## 2. Universal Rule Catalog (`universal.ts`)

| Rule ID | Severity | Status | Description |
|---|---|---|---|
| `K8S-001` | high | open | Privileged Kubernetes container (`privileged: true`) |
| `K8S-002` | high | open | Pod shares host network namespace (`hostNetwork: true`) |
| `K8S-003` | medium | open | Container runs as root (`runAsUser: 0`) |
| `K8S-004` | high | manual_review | Unpinned `:latest` container image tag |
| `IAC-001` | high | manual_review | Public `0.0.0.0/0` CIDR network rule |
| `IAC-002` | critical | open | Public storage bucket ACL (`public-read` / `public-read-write`) |
| `IAC-003` | high | open | Wildcard IAM permission (`*`) |
| `IAC-004` | critical | open | Potential hardcoded credential in IaC template |
| `SRV-001` | medium | open | Permissive wildcard CORS in serverless/edge config |
| `SRV-002` | medium | open | Insecure `http://` origin or rewrite (non-localhost) |
| `SRV-003` | critical | open | Potential hardcoded secret in serverless/edge config |
| `PKG-001` | medium | manual_review | Unpinned dependency version (`*` or `latest`) |
| `PKG-002` | medium | manual_review | Lifecycle script downloading or executing shell commands |
| `PKG-003` | high | open | Insecure `http://` registry or package URL |
| `SEC-001` | critical | open | Potential hardcoded API key, token, or private key |
| `SEC-002` | high | open | TLS certificate verification disabled |
| `GOV-001` | low | open | TypeScript `strict: false` |
| `GOV-002` | low | open | TypeScript `noImplicitAny: false` |
| `CI-001` | high | open | Piping remote script directly into shell (`curl ... \| sh`) |
| `CI-002` | critical | open | Potential hardcoded secret in CI configuration |

*(Core GitHub Actions `GH-*`, Dockerfile `DF-*`, and Compose `DC-*` rules remain in `workflow.ts`, `dockerfile.ts`, and `compose.ts`.)*

---

## 3. Blast-Radius Graph Integration

All 10 `FileKind` values render as first-class file nodes inside [`BlastRadiusGraph.tsx`](../web/src/components/BlastRadiusGraph.tsx) via [`blastGraphLayout.ts`](../web/src/components/blastGraphLayout.ts):

- **Column 0:** File nodes (`workflow`, `dockerfile`, `compose`, `kubernetes`, `iac`, `serverless`, `supply_chain`, `secrets_headers`, `governance`, `ci_config`)
- **Column 1:** Findings linked to each file (sorted by line)
- **Column 2:** Cross-file attack chains (`CF-001`–`CF-008`), vertically centered relative to total band height:
  - `CF-001`–`CF-003`: CI/CD ↔ Dockerfile ↔ Compose
  - `CF-004` (critical): Public IaC (`IAC-001`/`IAC-002`) → privileged/root K8s (`K8S-001..003`) → optional root Dockerfile (`DF-001`)
  - `CF-005` (critical): Permissive Serverless CORS/HTTP (`SRV-001`/`SRV-002`) + hardcoded secret (`SEC-001`/`SRV-003`/`IAC-004`/`CI-002`)
  - `CF-006` (high): CI remote shell (`CI-001`) + package supply-chain risk (`PKG-002`/`PKG-001`)
  - `CF-007` (high): Unpinned K8s `:latest` (`K8S-004`) + weak Dockerfile (`DF-001`/`DF-002`)
  - `CF-008` (high): Disabled TLS verification (`SEC-002`) + plain HTTP endpoint (`PKG-003`/`SRV-002`)

---

## 4. Storage, Encryption & Leak Prevention

- Scans persist solely in SQLite (`server/data/gateloom.db`, WAL mode, `tenant_id` isolated, `summary_json` fast listing) via [`server/src/store.ts`](../server/src/store.ts).
- When `GATELOOM_DATA_KEY` is set, `scans.payload` is encrypted at rest with **`AES-256-GCM`** via [`server/src/payloadCrypto.ts`](../server/src/payloadCrypto.ts) (backwards-compatible with plaintext rows).
- Legacy `runs.json` auto-import was permanently removed — starting with an empty database always stays empty until a user triggers a real scan.
- Private secret files (`.env`, `*.pem`, `*.key`, `id_rsa`, `id_ed25519`) are strictly blocked on GitHub App, PR creation, and local workspace file endpoints.
