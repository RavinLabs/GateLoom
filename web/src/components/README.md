# components/

One component per file, props in, JSX out. No fetching inside components.

| File | Responsibility |
|---|---|
| `Sidebar.tsx` | App shell navigation (Overview/Findings/Graph/Diff/Audit/History) + LLM-mode badge |
| `ChainList.tsx` | Cross-file risk chains + diff/audit download links |
| `BlastRadiusGraph.tsx` | Full-viewport React Flow graph with `ResizeObserver` auto-fit, `F`/`Esc` shortcuts, clean-scan badge, and empty-filter overlay |
| `FindingsList.tsx` | Findings workspace: clickable status KPIs, severity chips, rounded-square `CustomSelect` filters + sort, distinct empty states, Export JSON, sticky detail drawer with copy & preview |
| `DiffPanel.tsx` | GitHub-PR-style Verified Patch Diff: 5 KPIs, per-file collapsible cards, `Unified / Split` toggle, line wrap, clean-scan verification summary, expandable verification attempts |
| `AuditPanel.tsx` | SHA-256 audit trail: client-side `Verify chain`, stage counts, head/hash copy, `Expand all / Collapse all`, CSV + JSON export |
| `HistoryPanel.tsx` | Past scans list; click reloads a full run |
| `AgentSwarmPanel.tsx` | Agent tree (supervisor + subagents) with status/duration per agent |
| `McpPanel.tsx` | Integrations view: MCP server config snippet + tool list |
| `ProviderPicker.tsx` | Searchable provider catalog popover (15 OpenAI-compatible providers, tiles + hosts) |
| `SettingsPanel.tsx` | Settings page: left section nav (Profile & General / AI Provider / Integrations / Data) + right content pane, sticky save bar (`settings.css` alongside) |
| `ProfileAccountCard.tsx` | Profile & General account details: GitHub avatar/name/email, active session count, Logout / Logout all devices, plus isolated masked Super Admin card (`super_admin` only) |
| `WelcomeAuthScreen.tsx` | Split-screen SaaS login (GitHub OAuth + secret nickname admin door) & Electron Offline vs Cloud Sync welcome screen |
| `AdminPanel.tsx` | Super Admin metadata-only console: users, `CustomSelect` plan picker, suspend/delete, Level 2 Browser Mode toggle, audit events |
| `ModelsPreview.tsx` | Discovered-models preview list inside AI Provider settings; click to assign advisor/fast/strong |
| `BlastGraphNodes.tsx` | Graph custom node views (file/finding/chain) + status helpers + StatusFilter type |
| `blastGraphLayout.ts` | Pure graph layout engine: banded columns (files → their findings → chains), selection dimming |
| `BlastGraphPanels.tsx` | Graph toolbar (filters/search/tools) + node inspector drawer |
| `RsFilesTab.tsx` | Right-sidebar Files tab: live GitHub App repo explorer (`RsGitHubSection.tsx`) + local folder browser (Offline Electron only) |
| `RsGitHubSection.tsx` | Live GitHub App repository picker (`CustomSelect`) + nested file tree reading in memory via 1-hour installation tokens |
| `RsPreviewTab.tsx` | Right-sidebar Universal Preview tab (auto-opens on file click with real filename): code, JSON, Markdown+Mermaid, SVG, images, PDF, Excel/CSV, DOCX, PPTX, binary fallback |
| `RsBrowserTab.tsx` | Right-sidebar GateLoom Secure Browser: Back/Forward/Reload/Home/Omnibox, sliding `Audit \| Live` toggle (native hardened `<webview>` on Electron, SSRF-safe `<iframe>` + Header Audit on Web), `⋯` menu (Zoom, Copy link, Hard reload, Open external, Clear history), per-user isolated history |
| `preview/` | Modular lazy-loaded previewers (`previewUtils.ts`, `MarkdownMermaidView.tsx`, `MediaPreview.tsx`, `SpreadsheetView.tsx`, `DocxView.tsx`, `PptxView.tsx`, `preview.css`) |
| `ComposerWelcome.tsx` | Informative Composer empty state: 3-step pipeline strip, 2×2 starter workflow cards, and quick slash-command hints |
| `ComposerTabBar.tsx` | Top multi-session tab bar (history drawer toggle, 4×4 Loom-Orbit status tiles, new tab, copy Session ID, export transcript) extracted from `ComposerPanel.tsx` |
| `OverviewEmptyDashboard.tsx` | Live zero-scan Overview dashboard showing connected GitHub App repos, KPIs, and one-click `Scan` buttons with inline progress & error banner |
| `RsRunsTab.tsx` | Right-sidebar Scan Runs tab: stored scan list |
| `RsDetailsTab.tsx` | Right-sidebar Details tab: scan metadata + summary JSON |
| `OverviewCharts.tsx` | Overview donut + trend + severity cards (pure SVG from run/stats) |
| `OverviewSideCards.tsx` | Overview artifacts/storage, this-month/services, and activity/recent-scans row |
| `overviewUtils.ts` | Overview formatting helpers (relative time, bytes, month range, heatmap palette) |
| `CustomSelect.tsx` | Styled single-select dropdown used across settings/forms |
| `ContextPanel.tsx` | Context usage breakdown panel + ring: OpenCode-style 2D squarified treemap, `Added \| Total \| Cache` timeline (exact sum invariant `lastCumulative === used`), live `/api/composer/tools` `contextMeta`, dynamic model budget, and `liveUsage` (`live` pill + provider usage tab) |
| `BottomDock.tsx` | Bottom dock: terminal, trace/agent activity, history panels under the center column |
| `TrajectoryView.tsx` | Agent trajectory visualization (bottom dock) |
| `ComposerPanel.tsx` | Composer chat orchestration: multi-session top tabs, isolated per-session `busyMap`/`abortMapRef`/`queueMap`, Steer & Queue, SQLite session sync via SSE (`composer:sessions:changed`), `liveUsage` emitter, attachments & effort/model state |
| `ComposerQueueBar.tsx` | Per-session Steer & Queue bar docked above the input: HTML5 drag-and-drop reorder with `before`/`after` drop lines, monochrome `↑ Steer` / `Run`, `Undo` to composer input, inline edit, remove, and clear |
| `ComposerSessionHistory.tsx` | Docked vertical Session History side drawer with smooth slide transition, search, rename, delete, and time groups (`Current`, `Today`, `Yesterday`, `Last 7 days`, `Older`) |
| `SessionStatusGrid.tsx` | Bespoke 4×4 GateLoom Loom-Orbit matrix indicator (dual opposing perimeter probes + diagonal 2×2 core cross-stitch) for running sessions, plus green/amber/red status dots |
| `ComposerDock.tsx` | Bottom composer dock: input (`Enter` queues while running, `Ctrl+Enter`/`Cmd+Enter` steers immediately), `+` menu, slash + `@` menus, model pill, **`Ask / Auto / Full` approval mode toggle**, Queue button, and 4×4 Loom-Orbit Stop button |
| `ModelPicker.tsx` | Model picker popover: search, discover, model list, effort selector (Minimal..Max) |
| `ComposerMessage.tsx` | Single chat message: OpenUI Lang streaming output (`../openui/OpenUiOutput.tsx`), auto-collapsing animated `Worked for … ›` activity group, permission dialog (`Allow / Always allow / Full access / Deny`), and `ComposerQuestionCard` |
| `ComposerQuestionCard.tsx` | Interactive mid-loop MCQ + custom-answer card emitted by `gateloom_ask_user` (single/multi-select chips, recommended badge, custom input, `Submit` / `Skip`) |
| `../openui/` | Official `@openuidev/react-lang` integration: 28 dark-mode Zod-typed components (`gateloomLibrary.tsx`), `<Renderer />` wrapper (`OpenUiOutput.tsx`), and styles (`gateloomOpenUi.css`) |
| `RightSidebar.tsx` | Docking right sidebar: closable tab strip (Start/Files/Preview/Terminal/Details), edge icon rail, collapse/expand with motion (`rightSidebar.css` alongside) |
| `RsStartPage.tsx` | Right-sidebar Start surface: medallion + surface cards that open tabs or main views |
| `statusClass.ts` | Shared status → CSS badge class mapping |

New views (History, detail drawer) get their own files here — `App.tsx` must stay a thin shell.
