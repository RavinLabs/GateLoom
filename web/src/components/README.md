# components/

One component per file, props in, JSX out. No fetching inside components.

| File | Responsibility |
|---|---|
| `Sidebar.tsx` | App shell navigation (Overview/Findings/Graph/Diff/Audit/History) + LLM-mode badge |
| `ScanInput.tsx` | Workspace tabs: GitHub URL / My GitHub (token + repo picker) / Local Path / Paste Files |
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
| `ComposerPanel.tsx` | Composer chat orchestration: messages, send flow, attachments handling, effort/model state |
| `ComposerDock.tsx` | Bottom composer dock: input, + menu (attach/commands/context/shell), slash + @ menus, model pill, send button |
| `ModelPicker.tsx` | Model picker popover: search, discover, model list, effort selector (Minimal..Max) |
| `ComposerMessage.tsx` | Single chat message (user bubble / assistant plain text + copy + meta/agents) |
| `ComposerSidebar.tsx` | Composer right context column: workspace selector, scanned files, recent scans, terminal log |
| `RightSidebar.tsx` | Docking right sidebar: closable tab strip (Start/Files/Preview/Terminal/Details), edge icon rail, collapse/expand with motion (`rightSidebar.css` alongside) |
| `RsStartPage.tsx` | Right-sidebar Start surface: medallion + surface cards that open tabs or main views |
| `statusClass.ts` | Shared status → CSS badge class mapping |

New views (History, detail drawer) get their own files here — `App.tsx` must stay a thin shell.
