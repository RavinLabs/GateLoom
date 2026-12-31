# web/test/core/

Tests for shared API clients, hooks, Markdown safety, model catalog, settings, and Admin panel.

| File | Covers |
|---|---|
| `apiClient.test.ts` | REST client helpers and error handling |
| `hooks.test.tsx` | Custom hooks (`usePanelResize`, `useLiveEvents`, etc.) |
| `markdown.test.tsx` | Safe Markdown rendering (`marked` + `DOMPurify`) |
| `modelCatalog.test.ts` | Per-model capability detection and effort clamping |
| `settings.test.ts` | Settings persistence, presets, and LLM overrides |
| `adminPanel.test.tsx` | Super Admin metadata console interactions |
