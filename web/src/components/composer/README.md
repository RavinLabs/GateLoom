# components/composer/

Multi-session AI Composer workspace, parallel subagent views, pickers, and context controls.

| File | Responsibility |
|---|---|
| `ComposerPanel.tsx` | Top-level Composer orchestration: multi-session tabs, streaming SSE/run state, Steer & Queue, compaction |
| `ComposerTabBar.tsx` | Multi-session tab bar with history toggle, Loom-Orbit status grid, Copy ID, and export |
| `ComposerSessionHistory.tsx` | Docked vertical Session History drawer with search, rename, delete, and date groups |
| `ComposerWelcome.tsx` | Empty-state workflow cards and slash-command hints |
| `ComposerMessage.tsx` | Message rendering, OpenUI Lang output, collapsible `Worked for …` activity, subagent tree, compaction divider, and Copy/`MD`/`PDF` |
| `ComposerQuestionCard.tsx` | Interactive mid-loop MCQ + custom-answer card emitted by `gateloom_ask_user` |
| `ComposerDock.tsx` | Bottom input dock: slash/`@` menus, `+` attachments, tools popover, model pill, approval mode toggle, Queue/Send/Stop |
| `ComposerQueueBar.tsx` | Per-session drag-and-drop Steer & Queue bar docked above the input |
| `AgentSwarmPanel.tsx` | Supervisor + subagent tree panel with status and duration |
| `ContextPanel.tsx` | Session context meter, token breakdown, compaction threshold, and live status |
| `ModelPicker.tsx` | Model search/discovery popover with reasoning-effort selector |
| `ModelsPreview.tsx` | Discovered-models list inside AI Provider settings |
| `ProviderPicker.tsx` | Searchable provider catalog popover |
| `SessionStatusGrid.tsx` | 4×4 Loom-Orbit matrix indicator and idle/done/error status dots |
| `*.css` | Co-located styles (`composer`, `composerActivity`, `composerDock`, `composerPicker`, `composerQueue`, `composerSidebar`, `composerWelcome`, `contextPanel`, `modelsPreview`, `providerPicker`, `sessionStatusGrid`, `toolsPopover`) |
