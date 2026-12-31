# components/sidebar/

Docking right sidebar with closable tabs and edge icon rail.

| File | Responsibility |
|---|---|
| `RightSidebar.tsx` | Sidebar container, tab strip, edge rail, resize & expand/collapse handling |
| `RsStartPage.tsx` | Start landing tab with quick cards to open sidebar tabs or views |
| `RsFilesTab.tsx` | Files tab uniting the GitHub App repo explorer and local folder browser |
| `RsGitHubSection.tsx` | Live GitHub App repository picker and in-memory file tree |
| `RsBrowserTab.tsx` | Secure Browser tab (`Audit \| Live` toggle, omnibox, history, hardened webview/iframe) |
| `RsPreviewTab.tsx` | Universal file preview tab delegating to lazy-loaded `../preview/` viewers |
| `RsRunsTab.tsx` | Saved Scan Runs list inside the sidebar |
| `RsDetailsTab.tsx` | Scan metadata, agent summary, and raw JSON view |
| `browserTab.css`, `rightSidebar.css`, `rsPanels.css` | Co-located right-sidebar styles |
