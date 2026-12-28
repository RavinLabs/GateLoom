# components/

One component per file, props in, JSX out. No fetching inside components.

| File | Responsibility |
|---|---|
| `Sidebar.tsx` | App shell navigation (Overview/Findings/Graph/Diff/Audit/History) + LLM-mode badge |
| `KpiGrid.tsx` | Summary KPI cards for a completed run |
| `ChainList.tsx` | Cross-file risk chains + diff/audit download links |
| `BlastRadiusGraph.tsx` | React Flow rendering; finding nodes clickable → opens Findings |
| `FindingsList.tsx` | Findings workspace: search + severity/status filters + detail drawer |
| `DiffPanel.tsx` | Verified unified diff + patch attempts list |
| `AuditPanel.tsx` | SHA-256 audit trail with chain-valid indicator |
| `HistoryPanel.tsx` | Past scans list; click reloads a full run |
| `AgentSwarmPanel.tsx` | Agent tree (supervisor + subagents) with status/duration per agent |
| `McpPanel.tsx` | Integrations view: MCP server config snippet + tool list |
| `ProviderPicker.tsx` | Searchable provider catalog popover (15 OpenAI-compatible providers, tiles + hosts) |
| `SettingsPanel.tsx` | Settings page: left section nav (Profile / AI Provider / Data) + right content pane, sticky save bar (`settings.css` alongside) |
| `ModelsPreview.tsx` | Discovered-models preview list inside AI Provider settings; click to assign advisor/fast/strong |
| `GitHubSettings.tsx` | Settings → GitHub Connection shell (composes native-gh + token sections via useGitHubConnection hook) |
| `BlastGraphNodes.tsx` | Graph custom node views (file/finding/chain) + status helpers + StatusFilter type |
| `blastGraphLayout.ts` | Pure graph layout engine: banded columns (files → their findings → chains), selection dimming |
| `BlastGraphPanels.tsx` | Graph toolbar (filters/search/tools) + node inspector drawer |
| `RsFilesTab.tsx` | Right-sidebar Files tab: local workspace browser (saved projects, tree) + scanned-files fallback |
| `RsPreviewTab.tsx` | Right-sidebar Preview tab: file viewer with finding-line highlights |
| `RsRunsTab.tsx` | Right-sidebar Scan Runs tab: stored scan list |
| `RsDetailsTab.tsx` | Right-sidebar Details tab: scan metadata + summary JSON |
| `OverviewCharts.tsx` | Overview donut + trend + severity cards (pure SVG from run/stats) |
| `OverviewSideCards.tsx` | Overview artifacts/storage, this-month/services, and activity/recent-scans row |
| `overviewUtils.ts` | Overview formatting helpers (relative time, bytes, month range, heatmap palette) |
| `CustomSelect.tsx` | Styled single-select dropdown used across settings/forms |
| `ContextPanel.tsx` | Context usage breakdown panel + ring (opened from composer/right sidebar) |
| `BottomDock.tsx` | Bottom dock: terminal, trace/agent activity, history panels under the center column |
| `TrajectoryView.tsx` | Agent trajectory visualization (bottom dock) |
| `ComposerPanel.tsx` | Composer chat orchestration: messages, send flow, attachments handling, effort/model state |
| `ComposerDock.tsx` | Bottom composer dock: input, + menu (attach/commands/context/shell), slash + @ menus, model pill, send button |
| `ModelPicker.tsx` | Model picker popover: search, discover, model list, effort selector (Minimal..Max) |
| `ComposerMessage.tsx` | Single chat message (user bubble / assistant plain text + copy + meta/agents) |
| `ComposerSidebar.tsx` | Composer right context column: workspace selector, scanned files, recent scans, terminal log |
| `RightSidebar.tsx` | Docking right sidebar: closable tab strip (Start/Files/Preview/Terminal/Details), edge icon rail, collapse/expand with motion (`rightSidebar.css` alongside) |
| `RsStartPage.tsx` | Right-sidebar Start surface: medallion + surface cards that open tabs or main views |
| `statusClass.ts` | Shared status → CSS badge class mapping |

New views (History, detail drawer) get their own files here — `App.tsx` must stay a thin shell.
