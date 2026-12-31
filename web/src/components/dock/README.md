# components/dock/

Collapsible bottom dock console beneath the main workspace column.

| File | Responsibility |
|---|---|
| `BottomDock.tsx` | Dock container with resize handle and `Terminal`, `Trajectory`, and `Trace` tabs |
| `TrajectoryView.tsx` | Hierarchical `agentId` / `parentAgentId` execution timeline with timings and filters |
| `bottomDock.css` | Dock frame, resize handle, and tab strip styles |
| `bottomDockPanels.css` | Console terminal, action log, and trace panel styles |
| `trajectory.css` | Styles for `TrajectoryView.tsx` |
