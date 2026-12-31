# web/src/hooks/

Reusable React hooks shared across the app shell and feature panels.

| File | Responsibility |
|---|---|
| `useComposerQueue.ts` | Per-session Steer & Queue state with reorder, edit, undo, and remove actions |
| `useLiveEvents.ts` | SSE `/api/events` subscription for real-time scan, workspace, session, and LLM metadata updates |
| `usePanelResize.ts` | Drag-to-resize pointer handling for docked side panels |
| `useWorkspaceFiles.ts` | Local workspace browsing state (status, tree, saved projects, binary-safe preview metadata) |
