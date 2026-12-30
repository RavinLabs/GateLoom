# Composer & Dual-Side Workspace Guide

GateLoom is **GitHub-first**, with **strictly opt-in local repository support**. Local folders are never auto-assigned on startup (`GET /api/workspace/status` returns `defaultRoot: undefined`, and `useWorkspaceFiles` starts empty).

```mermaid
sequenceDiagram
  actor User
  participant UI as ComposerPanel / Dock
  participant API as Express /api
  participant Agent as agentLoop.ts (SSE)
  participant Guard as resolveScopedRepo()
  participant GH as GitHub / Local Git

  User->>UI: Switch to Local & pick folder
  UI->>API: GET /api/workspace/git-remote?path=...
  API->>GH: git remote, branch, status --porcelain, gh api user
  GH-->>UI: githubSlug, branch, dirty, ghLogin, accountMatches
  User->>UI: Send prompt
  UI->>API: POST /api/composer/stream + workspaceContext
  API->>Agent: Inject workspaceContext into system prompt
  Agent->>Guard: Tool call (e.g. gateloom_list_prs)
  alt Repo matches linkedRepo or omitted
    Guard->>GH: Execute scoped call
    GH-->>Agent: Real output / streamed stdout
  else Repo differs from linkedRepo
    Guard-->>Agent: Reject mismatched repo
  end
  Agent-->>UI: SSE (reasoning, tool_start, tool_output, text, usage)
```

---

## 1. Animated `GitHub ↔ Local` Mode Toggle

In `web/src/components/ComposerDock.tsx`, users can switch between two workspace modes with a sliding pill toggle:

- **`GitHub` (default):** Targets the selected remote GitHub repository directly with zero conflict against local files.
- **`Local`:** Works on an explicitly chosen local repository folder **and** automatically links it to its exact GitHub `origin` remote (`owner/repo`) and active branch.

## 2. Automatic Git Remote, Dirty State & Account Check

`GET /api/workspace/git-remote?path=<localPath>` in `server/src/routes/workspace.ts` runs read-only, shell-free `git` / `gh` commands to return:

| Field | Source | Purpose |
| :--- | :--- | :--- |
| `githubSlug` | `git remote get-url origin` | Parses both HTTPS and SSH GitHub URLs into exact `owner/repo` |
| `branch` | `git branch --show-current` | Active local branch name |
| `dirty` | `git status --porcelain` | `true` if the working tree has uncommitted changes (`dirty` vs `clean` in the toggle tooltip) |
| `ghLogin` | `gh api user --jq .login` | Currently authenticated GitHub CLI username (or `null`) |
| `accountMatches` | `ghLogin` vs `githubSlug` owner | Case-insensitive check; Composer logs a warning if your `gh` account does not match the repo owner before mutating PRs or Actions |

## 3. Structured `workspaceContext` (Clean Chat History)

Instead of prefixing `[Active mode: ...]` directly into the user's message string, `ComposerPanel.tsx` sends a structured JSON object on `POST /api/composer/stream`:

```json
{
  "workspaceContext": {
    "mode": "local",
    "localPath": "/path/to/repo",
    "linkedRepo": "owner/repo",
    "branch": "main",
    "dirty": false
  }
}
```

`server/src/app.ts` sanitizes this payload and passes it into `runComposerAgentLoop` (`server/src/composer/agentLoop.ts`), which injects it into the **system prompt** — keeping user messages and history clean while guaranteeing the model sees the exact active mode, folder, linked repo, and branch.

## 4. `linkedRepo` Hard Guardrail Inside GitHub Tools

Inside `server/src/composer/agentTools.ts`, `resolveScopedRepo()` enforces the linked repository on:
- `gateloom_list_prs`
- `gateloom_list_actions`
- `gateloom_rerun_action`
- `gateloom_dispatch_workflow`

Behavior when `workspaceContext.linkedRepo` is set:
1. **Omitted `repo`:** Automatically defaults to `workspaceContext.linkedRepo`.
2. **Mismatched `repo`:** Rejects the tool call immediately rather than operating on a different or hallucinated repository.

## 5. Streaming Agent Loop & Parity Features

| Feature | Implementation |
| :--- | :--- |
| **Live SSE Streaming** | `POST /api/composer/stream` emits `reasoning`, `tool_start`, `tool_output`, `tool_done`, `text`, `usage`, and `compacted` events |
| **15 Real Tools** | 10 GateLoom/GitHub tools + 5 gated local workspace/git tools (`GATELOOM_ALLOW_LOCAL_PATHS=1`, secret-file blocklist, live `spawn` stdout streaming) |
| **Live Tool Inspector** | `GET /api/composer/tools` + rounded-square **`ⓘ`** popover in `ComposerDock.tsx` with search bar, `All`/`GateLoom`/`Local` tabs, and card layout |
| **Interactive Permissions** | `server/src/composer/permissions.ts` + `POST /api/composer/permission` (`Allow`, `Always allow`, `Deny`, 60s safe-deny timeout) |
| **OpenCode-Style Auto-Compaction** | `server/src/composer/compact.ts` compacts both history and **in-loop** messages automatically at 75–98% context (default `78%`) with LLM structured checkpoints (`<conversation-checkpoint>` + `<subagents>`), progressive transcript shrinking, HTTP 400/413 overflow retry (`[0.85, 0.7, 0.5, 0.35]`), `gateloom_compact_context` tool, and an expandable UI divider |
| **Interleaved Timeline** | Chronological `parts[]` rendering (`Thinking → Tool → Text → Tool → Answer`) in `ComposerMessage.tsx` |
| **Streaming Markdown** | Replaced by **OpenUI Lang** (`@openuidev/react-lang@1.4.3`, 28 native dark-mode components) — see [`docs/OPENUI_LANG.md`](./OPENUI_LANG.md) |
| **TUI Parity** | `server/src/cli/tui.ts` streams through the same `runComposerAgentLoop` with `y`/`a`/`n` permission keys |

## 6. Multi-Session Tabs, Steer & Queue, Persistent History & Exact Context Panel

| Feature | Implementation |
| :--- | :--- |
| **Parallel Multi-Session Isolation** | Browser-style open tabs (`openTabIds`) with independent per-session `busyMap`, `statusMap`, `abortMapRef`, and `queueMap` — multiple tabs running the same LLM model never interfere |
| **4×4 Loom-Orbit Status Indicator** | `SessionStatusGrid.tsx` + `sessionStatusGrid.css`: pure-CSS dual opposing perimeter comet orbit + diagonal 2×2 core cross-stitch (`running` cyan, `done` green, `stopped` amber, `error` red; ink mode inside the Send/Stop button; respects `prefers-reduced-motion`) |
| **Steer & Queue System** | `ComposerQueueBar.tsx`: enqueue multiple messages (with attachments) while running (`Enter` or Queue button), `Ctrl+Enter`/`Cmd+Enter` to steer immediately, HTML5 drag-and-drop reorder (`before`/`after` drop lines), inline edit, `Undo` back into composer input, remove/clear, auto-drain on normal completion |
| **Encrypted SQLite Chat Persistence** | `composerSessionsDb.ts` + `routes/composerSessions.ts` (`GET/PUT/PATCH/DELETE /api/composer/sessions`, `enc:v2:` per-tenant AAD AES-256-GCM, `PRAGMA secure_delete = ON`, `credentials: 'include'`), synced in real time over tenant-scoped SSE (`composer:sessions:changed`) |
| **Session History Side Drawer** | `ComposerSessionHistory.tsx`: docked sliding vertical drawer toggled from the rounded-square icon before tabs, with search, rename, clean delete (aborts stream, clears queue/status, closes tab), and time groups (`Current`, `Today`, `Yesterday`, `Last 7 days`, `Older`) |
| **28 Registered Agent Tools** | Includes `gateloom_ask_user` (mid-loop MCQ + custom answer pause/resume), 2 tenant-scoped cross-session tools (`gateloom_list_chat_sessions`, `gateloom_read_chat_session`), GitHub App & Secure Browser tools, plus **`Ask / Auto / Full`** approval modes (`POST /api/composer/permission` & `/api/composer/question`) |
| **Exact Context Panel** | `contextStats.ts` + `ContextPanel.tsx`: 2D squarified treemap, `Added \| Total \| Cache` timeline guaranteed to match total (`timeline.at(-1).cumulative === used`), zero phantom empty-section tokens, live `contextMeta` from `GET /api/composer/tools`, dynamic model context budget (`32k`–`1M`), and live `AgentUsage` (`live` pill + Provider Usage view) |
| **Animated Activity & Waveform** | `ComposerMessage.tsx` + `composerActivity.css`: finished `Thinking`/tool tiles auto-collapse into a single animated **`Worked for Xs · N steps ›`** row (GPU CSS grid accordion); `Agents working…` uses a distinct **5-bar cyan waveform + shimmer** |
| **Clean Top Bar** | Duplicate horizontal session chip row removed; compact **`Download`** export icon placed beside Copy Session ID |
