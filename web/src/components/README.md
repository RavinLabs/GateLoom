# web/src/components/

Feature-grouped UI components (1 level deep, stylesheets co-located with their feature).

| Folder | Responsibility |
|---|---|
| `admin/` | Super Admin metadata-only console (`AdminPanel.tsx`) |
| `auth/` | SaaS/Desktop welcome & login screen, profile card, and aurora canvas |
| `composer/` | Multi-session AI Composer chat, swarm panel, pickers, queue bar, context meter, and session history |
| `dock/` | Bottom dock console (`Terminal`, `Trajectory`, `Trace`) |
| `graph/` | Interactive React Flow Blast-Radius Graph, custom nodes, layout engine, and inspector |
| `layout/` | App shell chrome: left `Sidebar` and desktop `TitleBar` |
| `overview/` | Overview dashboard charts, empty dashboard, side cards, categories, and formatting helpers |
| `preview/` | Modular lazy-loaded universal file previewers (Markdown/Mermaid, media, spreadsheets, DOCX, PPTX) |
| `security/` | Findings list, Verified Patch Diff, SHA-256 Audit Trail, Cross-File Chain list, and Scan History |
| `settings/` | Settings panel, Updates tab (desktop auto-updater), MCP integrations, and Rules editor |
| `sidebar/` | Docking Right Sidebar (`Start`, `Files`, `Browser`, `Preview`, `Scan Runs`, `Details`) |
| `ui/` | Shared generic UI primitives (`CustomSelect`, `GlobalTooltip`, `MarkdownText`) |

Each subfolder has its own `README.md` listing exact files and responsibilities.
