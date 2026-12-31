# server/src/github/

All GitHub integrations: GitHub App JWT/installation tokens, adaptive repo snapshots, PR Gates, Actions ops, and native `gh` CLI detection.

| File | Responsibility |
|---|---|
| `github.ts` | Adaptive full-tree GitHub config & security-code fetcher across all 8 scanner categories (`fetchGitHubRepoSnapshot`, `MAX_FILES = 60`, parallel fetch, `2 MB` lockfiles, stack detection, coverage metadata) |
| `githubApp.ts` | Zero-dependency GitHub App client: RS256 JWT, cached 1-hour installation tokens, persistent SQLite repo cache fallback, tree & binary-safe file reading, PR creation, HMAC-SHA256 webhook verification |
| `githubApi.ts` | Token validation and repository listing for the connect-GitHub workspace flow |
| `githubOpsApi.ts` | GitHub Pull Requests, Actions workflow runs, workflow dispatch, and re-run API client |
| `githubPowerOps.ts` | Power-user REST helpers: PR diff (capped), PR comment, branch list/create, code search, and single-package `OSV-CVE` bump PRs |
| `githubPrGate.ts` | Automated PR security gate evaluator and check/comment formatter |
| `ghCli.ts` | Native GitHub CLI (`gh`) detection via `spawnSync` without a shell (used by `doctor` and Composer local mode) |

Note: Composer tools resolve tokens through the unified `resolveGitHubToken()` helper so GitHub App installations work consistently across all tools.
