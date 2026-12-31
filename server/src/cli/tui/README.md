# server/src/cli/tui/

Interactive full-screen GateLoom Terminal UI (TUI).

| File | Responsibility |
|---|---|
| `tui.ts` | Main TUI loop, session state, slash commands (`/compact`, `/update`, etc.), and event wiring |
| `tuiRender.ts` | Draws header, multi-tab bar, scrollable transcript, compaction dividers, input prompt, and status bar |
| `tuiActions.ts` | Action handlers triggered by slash commands, shortcuts, and menu selections |
| `tuiLineKeys.ts` | Prompt line keyboard navigation and editing shortcuts |
| `tuiMenus.ts` | Interactive slash-command picker, searchable settings overlay, and model/effort menus |
| `tuiMouse.ts` | SGR mouse event parser and hit-testing for tab bar, close buttons, status bar, and prompt meta |
| `tuiSecurityCommands.ts` | Security slash commands (scan, doctor, explain, history, export) inside the TUI |
| `tuiSettingsKeys.ts` | Arrow/toggle/filter key handling inside the searchable settings overlay |
| `lineEdit.ts` | Pure single-line editor buffer helpers (cursor movement, insert, delete) |
