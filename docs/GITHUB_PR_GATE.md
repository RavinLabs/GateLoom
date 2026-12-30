# Native GitHub PR Gate & Check Runs

GateLoom acts as a native **GitHub PR merge-blocker** with **inline diff annotations**, **cross-file delta filtering**, **coverage transparency**, **SHA-256 audit receipt hashes**, and **idempotent sticky PR summary comments**.

---

## Architecture

```mermaid
flowchart LR
  PR["GitHub pull_request Webhook<br/>(opened / synchronize / reopened / ready_for_review)"] --> DIFF["Parse Unified PR Diff<br/>(added/modified lines per file)"]
  PR --> SCAN["Adaptive Full-Tree Scan<br/>(60 files · 6-lockfile OSV.dev · CF-001..008)"]
  DIFF --> EVAL["Delta Gate Evaluator<br/>(PR-introduced vs Pre-existing backlog)"]
  SCAN --> EVAL
  EVAL --> CHECK["GitHub Check Run<br/>(success / neutral / failure + up to 50 inline annotations)"]
  EVAL --> COMMENT["Sticky PR Comment<br/>(PATCH <!-- gateloom-pr-gate --> — zero spam)"]
  EVAL --> SSE["Live SSE Broadcast<br/>(scan:saved + pr_gate:completed)"]
```

---

## Why It Beats Typical PR Bots

| Capability | Typical PR Security Bot | GateLoom Native PR Gate |
| :--- | :---: | :---: |
| **Blocks only PR-introduced findings** (separates legacy backlog) | Often noisy | **Yes** (file + line hunk diff matching) |
| **Cross-file risk chains (`CF-001`–`CF-008`)** | Single-file only | **Yes** (flags chains touching PR files) |
| **Idempotent sticky comment** | Spams new comment per push | **Yes** (`PATCH`es single `<!-- gateloom-pr-gate -->` comment) |
| **Exact coverage / blind-spots pill** | Often hidden | **Yes** (e.g., `57/417 tree files · stacks=[...]`) |
| **SHA-256 audit receipt hash** | No | **Yes** (links PR verdict directly to `audit.json`) |
| **Dry-run preview in CLI, Composer & MCP** | Rarely | **Yes** (`--dry-run` / `dryRun: true`) |

---

## Usage Across All 4 Surfaces

### 1. Automatic GitHub App Webhook
Configure your GitHub App to send **`pull_request`** events to `POST /api/github-app/webhook` with **Checks (`Read & write`)** and **Pull requests (`Read & write`)** permissions. Every `opened`, `synchronize`, `reopened`, or `ready_for_review` event automatically:
1. Fetches the PR unified diff and full-tree repo snapshot in memory (zero clone).
2. Runs the deterministic scanner + 6-lockfile OSV.dev + cross-file chain engine.
3. Separates `PR-introduced` findings from `Pre-existing` backlog.
4. Posts a **`GateLoom Security Gate`** Check Run with inline annotations.
5. Creates or updates the single sticky PR comment and emits `pr_gate:completed` over SSE.

### 2. CLI (`gateloom pr-gate`)
```bash
# Preview locally without posting to GitHub
gateloom pr-gate RavinLabs/Corridor-Audit 12 --dry-run

# Post real Check Run + sticky comment (fails with exit code 1 on high/critical PR findings)
gateloom pr-gate https://github.com/owner/repo 12 --fail-on high
```

### 3. Composer & MCP Tool (`gateloom_github_pr_gate`)
- **Composer (`41` tools):** approval-gated under `SERIOUS_TOOLS` in `ask`/`auto` modes (`dryRun: true` previews safely).
- **MCP (`20` tools):** exposed over stdio and Streamable HTTP `/mcp` with `{ repoUrl, prNumber, failOn?, dryRun?, githubToken? }`.

---

## Source & Tests
- Engine & GitHub API client: [`server/src/githubPrGate.ts`](../server/src/githubPrGate.ts)
- Webhook integration: [`server/src/routes/githubApp.ts`](../server/src/routes/githubApp.ts)
- Unit tests: [`server/test/unit/prGate.test.ts`](../server/test/unit/prGate.test.ts)
