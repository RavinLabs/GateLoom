# Honest Tool Comparison — Why GateLoom Exists

GateLoom does **not** try to replace every linter or CVE database. Each existing tool excels at its own job — **GateLoom focuses specifically on cross-file CI/CD ↔ container correlation, deterministic patch re-verification, and tamper-evident audit receipts.**

---

## 1. Open-Source & SaaS Comparison Matrix

| Tool | Type | Primary Focus | Cross-File (`workflow` ↔ `Dockerfile` ↔ `Compose`) | In-Memory Patch Re-Verify Loop | Honest `manual_review` (No Fabricated SHAs) | SHA-256 Audit Receipt | Interfaces |
| :--- | :---: | :--- | :---: | :---: | :---: | :---: | :--- |
| **`gh` (GitHub CLI)** | Open Source | Managing GitHub (PRs, Actions, repos, auth) | No | No | N/A | No | CLI |
| **Zizmor** | Open Source (Rust) | Deep GitHub Actions SAST (injections, `pull_request_target`, permissions) | No (workflows only) | No (advisory / partial autofix) | N/A | No | CLI |
| **actionlint** | Open Source (Go) | GitHub Actions YAML syntax, expression & schema correctness | No (workflows only) | No | N/A | No | CLI |
| **Hadolint** | Open Source (Haskell) | Dockerfile AST linting + ShellCheck on `RUN` | No (Dockerfiles only) | No | N/A | No | CLI |
| **Trivy** | Open Source (Go) | CVEs in images/OS/deps, secrets & IaC misconfigs | No (per-artifact/file) | No | N/A | No | CLI |
| **StepSecurity** | SaaS / OSS | GitHub Actions hardening & runtime egress monitoring | No (CI workflow/runtime) | Partial (PR hardening) | — | No | Web + GitHub App + CLI |
| **GitHub Code Scanning Autofix** | SaaS (GitHub) | AI-drafted fixes for CodeQL security alerts | CodeQL dataflow in source code | Partial (PR review) | — | No | GitHub UI |
| **GateLoom** | Open Source (Apache-2.0) | **Cross-file CI/CD ↔ container risk chains + verified patches** | **Yes (`CF-001`–`CF-003`)** | **Yes (parse + rule cleared + 0 regressions)** | **Yes (`DF-002`, `GH-005`, etc.)** | **Yes (`audit.json`)** | **Desktop + Web + TUI + CLI + MCP** |

---

## 2. How GateLoom Complements Existing Tools

- **Use `gh` CLI** to manage repos, PRs, and Actions — GateLoom actually uses `gh` under the hood when available.
- **Use `actionlint`** for strict YAML/expression syntax checking and **`zizmor`** for deep single-file GitHub Actions SAST.
- **Use `hadolint`** for deep Dockerfile + ShellCheck best practices.
- **Use `trivy`** to scan built container images and lockfiles for OS/library CVEs.
- **Use `GateLoom`** to **connect the dots across your workflow, Dockerfile, and Compose files**, reconcile conflicting constraints (`CF-001`–`CF-003`, `CTX-LOCAL-DEV`), generate unified `git diff` patches verified in memory, honestly flag external digests/SHAs as `manual_review`, and export a SHA-256 hash-chained audit receipt.

## 3. Why Not Just Use `gh`?

`gh` (GitHub CLI) **manages** GitHub (PRs, issues, actions, repos) — it **does not analyze or verify security across your CI/CD and container files**.

| Capability | `gh` (GitHub CLI) | **GateLoom** |
| :--- | :---: | :---: |
| List/manage PRs, Actions, repos | Yes | Uses `gh` under the hood |
| Parse `.github/workflows/*.yml`, `Dockerfile`, & `docker-compose*.yml` together | **No** | **Yes** (exact AST line citations) |
| Prove a secret in a workflow enters a `Dockerfile` `ARG`/`ENV` (`CF-001`) | **No** | **Yes** |
| Chain broad CI permissions / `pull_request_target` to a `root` container (`CF-002`) | **No** | **Yes** |
| Catch untrusted `${{ github.event.* }}` injection inside a Docker build job (`CF-003`) | **No** | **Yes** |
| Generate a patch **and re-parse/re-scan it** in memory to prove 0 regressions | **No** | **Yes** |
| Honestly mark external SHAs/digests as `manual_review` (never guess) | **No** | **Yes** |
| Produce a **unified `git diff`** + **SHA-256 hash-chained audit receipt** | **No** | **Yes** |
| Render an interactive **Blast-Radius Graph** | **No** | **Yes** |

**One-line summary:**
> `gh` is the **remote control for GitHub**; **GateLoom** is the **cross-file security verifier** that catches risks spanning workflows, Dockerfiles, and Compose files, proves its own patches don't introduce regressions, and seals the result with a SHA-256 audit receipt.

## 4. Honest Limitations of GateLoom

- **No CVE database:** GateLoom analyzes configuration files statically — pair it with **Trivy** for OS/package CVE scanning.
- **No runtime container/CI monitoring:** Unlike **StepSecurity** runtime agents, GateLoom performs static analysis only and never executes untrusted code.
- **Scope of patch verification:** Re-verification proves *valid syntax + targeted rule cleared + zero new configured rule regressions* — not full runtime correctness or total system security.
