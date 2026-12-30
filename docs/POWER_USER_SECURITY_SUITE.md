# Power-User Security Suite (`v0.77.0`)

GateLoom goes beyond single-file YAML linting by combining **adaptive full-tree repository discovery**, **multi-ecosystem live CVE auditing**, **real TypeScript Compiler AST taint analysis**, **Trivy-backed container image scanning**, **agentless runtime surface probing**, **SARIF 2.1.0 reporting**, **Unified One-Pass PR Gate**, **AST dependency reachability**, **supply-chain behavioral & npm tarball inspection**, **polyglot SAST**, **custom `.gateloom/rules.yml` DSL + Web Rule Editor**, **CI hardening auto-patcher**, and **48 Composer (47 worker + up to 6 parallel subagents) / 26 MCP agent tools** inside a single non-root container (`Node 22 + SQLite WAL + SSE`).

> **Scope & Honesty Principle:** Every analyzer states its exact scope on every run. GateLoom never fabricates CVEs, never executes untrusted repository code, and never stores raw user source code or raw OAuth tokens in SQLite.

---

## 1. End-to-End Architecture

```mermaid
flowchart LR
  subgraph Entry["Interfaces (Shared Backend & CLI Core)"]
    WEB["Web / Electron UI<br/>(OpenUI Lang · 54 tools)"]
    CLI["gateloom CLI / TUI<br/>(login · scan · sast · probe)"]
    MCP["MCP Server<br/>(26 tools · stdio & /mcp)"]
  end

  subgraph Engine["Verification & Security Suite (In-Memory)"]
    TREE["Adaptive Full-Tree Discovery<br/>(60 files · 8x parallel · 2 MB lockfiles)"]
    RULES["8-Category Config Rules<br/>(GH/DF/DC/K8S/IAC/SRV/PKG/SEC/GOV/CI)"]
    OSV["OSV.dev Batch CVE Audit<br/>(6 lockfiles · up to 500 pkgs)"]
    AST["TypeScript AST Taint SAST<br/>(SQLi · CMDi · FS · SSRF · eval)"]
    POSTURE["Repo Posture API<br/>(CI · CODEOWNERS · Branch · Secrets)"]
    IMG["Container Image Scanner<br/>(Trivy JSON or static fallback)"]
    RT["Runtime Surface Probe<br/>(SSRF-safe headers + 6 paths)"]
  end

  subgraph Output["Verified Outputs & Guardrails"]
    CHAIN["CF-001..CF-008 Chains<br/>+ Blast-Radius Graph"]
    AUDIT["SHA-256 Hash-Chained<br/>audit.json Receipt"]
    SARIF["SARIF 2.1.0 Export<br/>(GitHub Code Scanning)"]
    PR["Approval-Gated PRs<br/>(Verified Fixes & CVE Bumps)"]
  end

  WEB --> TREE
  CLI --> TREE
  MCP --> TREE
  TREE --> RULES
  TREE --> OSV
  TREE --> AST
  TREE --> POSTURE
  CLI --> IMG
  CLI --> RT
  RULES --> CHAIN
  OSV --> PR
  CHAIN --> AUDIT
  AUDIT --> SARIF
```

### ASCII Dataflow (Zero-Clone In-Memory Pipeline)

```text
  GitHub App (1h Token) / Local Workspace
                  │
                  ▼
      ┌───────────────────────────┐
      │ Full Git Tree Discovery   │  1 API call · detects stack · never clones
      └────────────┬──────────────┘
                   │  8× parallel fetch (up to 60 files, lockfiles ≤ 2 MB)
     ┌─────────────┼─────────────┬─────────────┐
     ▼             ▼             ▼             ▼
  8-Category    OSV.dev       TS AST        Posture
  Config Rules  6 Lockfiles   Taint SAST    API / Tree
  (GH/DF/DC/    (≤ 500 pkgs)  (Zero regex   (CI / Owners /
   K8S/IAC/...)                false pos.)   Branch / Sec.)
     └─────────────┴──────┬──────┴─────────────┘
                          ▼
             ┌─────────────────────────┐
             │ Patch Re-Verify + Graph │  CF-001..CF-008
             │ SHA-256 Audit Receipt   │  audit.json · git diff · SARIF 2.1.0
             └─────────────────────────┘
```

---

## 2. New Security Modules & Rule Catalog

| Module | Source | Key Capabilities & Rule IDs |
|---|---|---|
| **Multi-Ecosystem OSV.dev Auditor** | [`server/src/scanner/osvAudit.ts`](../server/src/scanner/osvAudit.ts) | Batch-queries `api.osv.dev/v1/querybatch` (100/batch, up to **500 packages**, reports `checked/total` when capped) across `package-lock.json` (`npm`), `pnpm-lock.yaml`, `yarn.lock`, `requirements.txt` (`PyPI`), `go.sum` (`Go`), and `Cargo.lock` (`crates.io`). Emits **`OSV-CVE`**. |
| **App-Security & Posture Rules** | [`server/src/scanner/appSecurityCode.ts`](../server/src/scanner/appSecurityCode.ts) | Scans framework configs (`next/vite/nuxt/svelte/astro/webpack.config.*`), `middleware.*`, `routes/**`, `api/**/route.*`, `security/` & `auth/` code. Emits **`APP-TLS-DISABLED`**, **`APP-CORS-WILDCARD`**, **`APP-EVAL`**, **`APP-HTML-INJECTION`** *(DOMPurify-aware)*, redacted **`APP-SECRET-LITERAL`**, **`GOV-NO-CI`**, **`GOV-NO-CODEOWNERS`**. |
| **GitHub Repo Posture Helper** | [`server/src/scanner/repoPosture.ts`](../server/src/scanner/repoPosture.ts) | Read-only GitHub API check for branch protection, required status checks, Dependabot alerts, and secret scanning. Emits **`GOV-BRANCH-UNPROTECTED`**, **`GOV-SECRET-SCAN-OFF`**. |
| **TypeScript Compiler AST Taint SAST** | [`server/src/scanner/astSast.ts`](../server/src/scanner/astSast.ts) | Zero-regex `ts.createSourceFile()` intra-procedural taint tracking (`req.query/body/params/headers/cookies`, `searchParams.get`, `process.argv`, `window.location`) → sinks. Emits **`AST-SQLI`**, **`AST-CMDI`**, **`AST-PATH-TRAVERSAL`**, **`AST-SSRF`**, **`AST-EVAL`**. |
| **Container Image / OS CVE Scanner** | [`server/src/scanner/containerImageScan.ts`](../server/src/scanner/containerImageScan.ts) | Runs local **Trivy CLI** (`trivy image --format json`, no shell, validated image refs) when available; otherwise runs honest static checks (**`IMG-UNPINNED-DIGEST`**, **`IMG-LATEST-TAG`**, **`IMG-OLD-BASE`**) without fabricating CVEs. |
| **Agentless Runtime Surface Probe** | [`server/src/scanner/runtimeCspm.ts`](../server/src/scanner/runtimeCspm.ts) | SSRF-safe HTTP/TLS header audit (`RT-HDR-*`) + probes `/.env`, `/.git/HEAD`, `/actuator/env`, `/metrics`, `/debug/vars`, `/swagger.json` (`RT-EXPOSED-ENDPOINT`, ignores SPA HTML fallbacks). Explicitly documents agentless HTTP scope (no fake eBPF). |
| **SARIF 2.1.0 Exporter** | [`server/src/scanner/sarif.ts`](../server/src/scanner/sarif.ts) | Generates spec-valid SARIF 2.1.0 JSON for GitHub **Security → Code Scanning**. |
| **GitHub Power Ops** | [`server/src/githubPowerOps.ts`](../server/src/githubPowerOps.ts) | PR unified diffs, PR security comments, branch listing/creation, GitHub Code Search, and single-package `OSV-CVE` version-bump PRs (mutating ops gated behind `Ask`/`Auto`/`Full` approvals). |

---

## 3. CLI Power-User Reference

```bash
# Authenticate CLI with your signed-in web account (stored 0600 in ~/.gateloom/cli-auth.json)
gateloom login --server http://localhost:8787 --token <session-token>
gateloom logout

# Full adaptive repo scan (auto-loads .env + gh auth token fallback for private repos)
gateloom scan https://github.com/owner/repo --json

# Export unified diff, SHA-256 audit receipt, or SARIF 2.1.0
gateloom export sarif <scan-id> -o gateloom.sarif.json
gateloom export audit <scan-id> -o audit.json
gateloom export diff  <scan-id> -o fixes.diff

# Specialized analyzers
gateloom sast <path|github-url> [--json]
gateloom image-scan node:22-alpine [--json]
gateloom runtime-probe https://example.com [--json]
gateloom header-scan https://owasp.org [--json]

# Diagnostics & version
gateloom doctor
gateloom --version
```

---

## 4. Real Verified Benchmark (Sample Next.js/TS App · 417 files)

| Milestone | Files Scanned | OSV.dev Packages | Real Findings | False Positives | Audit Chain |
|---|---:|---:|---:|---:|---|
| **Baseline (20-file matcher)** | `5 / 417` | `0` | `0` *(blind)* | `0` | `VALID` |
| **Adaptive full-tree + 120-pkg OSV** | `23 / 417` | `120` | `3` | `0` | `VALID` |
| **Paginated 500-pkg OSV + API routes** | **`57 / 417`** | **`500`** | **`6`** (`zod`, `esbuild`, `hono`, `katex`, `GOV-NO-CI`, `GOV-NO-CODEOWNERS`) | **`0`** | **`VALID` (`81,233 B`)** |

*(Additional GateLoom self-audit verification: `164+` source files scanned → **`0` findings**, `.github/CODEOWNERS` added, `server/` `diff@10.0.1` → **`0` npm audit vulnerabilities**, **`177/177` server unit tests passing**.)*

---

## 5. Persistent GitHub Repo Cache & Webhook Loop

- `github_installations` stores `cached_repos_json` and `repos_synced_at` in SQLite (`WAL`, `secure_delete = ON`).
- Overview never blanks to *"No repositories linked yet"* during transient GitHub API failures — cached repos render immediately with a clear amber sync warning banner.
- Verified `push` webhooks on `POST /api/github-app/webhook` trigger non-blocking background full-tree rescans and emit live SSE `scan:saved` / `workspace:changed` events.
