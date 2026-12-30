# Custom Org Rules DSL & CI Runner Hardening

GateLoom closes the final two workflow gaps against Semgrep and StepSecurity with zero bloat:

1. **Custom Org Policy Rules (`.gateloom/rules.yml`)** — Define company-specific rules once and run them across GitHub repos, local workspaces, CLI, Composer, and MCP.
2. **CI Runner Hardening & Egress Policy Generator (`ciHardening.ts`)** — Audits GitHub Actions workflows for egress/tampering posture and generates a ready-to-deploy `step-security/harden-runner` + `persist-credentials: false` snippet.

---

## 1. Custom Rules DSL (`.gateloom/rules.yml`)

```yaml
version: 1
rules:
  - id: ORG-NO-CONSOLE-LOG
    severity: medium            # critical | high | medium | low
    pattern: "console\\.log\\(" # regex (bounded <= 240 chars) or literal `contains:`
    files: "*.ts"               # glob or array of globs
    exclude: "*.test.ts"        # optional exclusion glob
    message: "Use structured logger instead of console.log"
    remediation: "Import logger from src/logger.ts"
    enabled: true
```

- **Safe by design:** parsed with `yaml` (no `eval`), invalid regexes emit warnings instead of crashing, and commented lines are automatically skipped.

---

## 2. CI Runner Hardening Rules

| Rule ID | Severity | Check |
| :--- | :---: | :--- |
| **`CI-HARDEN-NO-EGRESS-POLICY`** | `medium` | Workflow has no `step-security/harden-runner` egress control. |
| **`CI-HARDEN-PERSIST-CREDS`** | `medium` | `actions/checkout` omits `persist-credentials: false`. |
| **`CI-HARDEN-NO-TIMEOUT`** | `low` | Workflow job omits `timeout-minutes`. |
| **`CI-HARDEN-REMOTE-EXEC`** | `high` | Remote `curl`/`wget` piped directly to `sh`/`bash` in CI. |
| **`CI-HARDEN-ENV-INJECTION`** | `critical` | Untrusted `${{ github.event.* }}` written to `$GITHUB_ENV`/`$GITHUB_PATH`. |

> **Honest scope:** GateLoom does not run a privileged agent inside GitHub's ephemeral runners; instead it detects weak workflow posture statically and auto-generates a least-privilege `harden-runner` egress allowlist (`api.github.com:443`, `registry.npmjs.org:443`, `pypi.org:443`, `registry-1.docker.io:443`, `proxy.golang.org:443`).

---

## 3. CLI, Web UI, Composer (`47` tools) & MCP (`26` tools)

```bash
gateloom rules <path|github-url> [--json]
gateloom ci-harden <path|github-url> [--json]
```

- **Web Rule Editor:** `Settings` → **Custom Org Rules Editor** (`RulesEditorSection.tsx` + `POST /api/rules/test`) with live matching and one-click **Commit PR**.
- **Verified CI Auto-Patcher:** `patchWorkflowHardening()` deterministically adds `timeout-minutes: 15`, `persist-credentials: false`, and `step-security/harden-runner@v2` (`egress-policy: audit`), re-parsing YAML to confirm `syntaxValid: true`.
- **Composer & MCP tools:** `gateloom_custom_rules`, `gateloom_ci_harden`
- **Source & tests:** [`server/src/scanner/customRules.ts`](../server/src/scanner/customRules.ts), [`server/src/scanner/ciHardening.ts`](../server/src/scanner/ciHardening.ts), [`server/test/unit/customRules.test.ts`](../server/test/unit/customRules.test.ts), [`server/test/unit/ciHardening.test.ts`](../server/test/unit/ciHardening.test.ts)
