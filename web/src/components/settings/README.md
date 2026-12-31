# components/settings/

Application configuration, desktop updates, MCP integrations, and custom rules.

| File | Responsibility |
|---|---|
| `SettingsPanel.tsx` | Left-nav settings container (`Profile & General`, `AI Provider`, `Integrations`, `Updates`, `Data`) |
| `SettingsUpdatesTab.tsx` | Desktop in-app auto-updater UI: version comparison, changelog accordion, progress, cancel, temp-cache reuse |
| `McpPanel.tsx` | MCP server configuration snippet and tool listing |
| `RulesEditorSection.tsx` | Custom YAML/security rule editor section |
| `settings.css`, `githubSettings.css` | Co-located settings styles |
