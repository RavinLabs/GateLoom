# web/test/

Frontend unit and component tests (Vitest + React Testing Library + jsdom, with V8 coverage via `@vitest/coverage-v8`).

```bash
npm test                                  # vitest run
npx vitest run --coverage                 # run with V8 coverage report
```

| File | Covers |
|---|---|
| `apiClient.test.ts` | REST client helpers, error mapping, request/response parsing |
| `blastGraph.test.ts` | `buildLayout` node/edge layout, status/search filters, 1-hop selection dimming |
| `components.test.tsx` | Core UI panel rendering (`jsdom`) |
| `components2.test.tsx` | Composer, findings, chains, audit, context, overview, and settings interactions |
| `components3.test.tsx` | Provider/model pickers, trajectory view, and navigation panels |
| `composerSessions.test.ts` | Session persistence round-trip in `localStorage`, legacy-message backfill, titles, export |
| `contextStats.test.ts` | Context token estimation categories + formatting |
| `hooks.test.tsx` | `useLiveEvents`, `useGitHubConnection`, `usePanelResize`, `useWorkspaceFiles` |
| `modelCatalog.test.ts` | Per-model capability auto-detection, effort clamping, API effort mapping, slot routing |
| `overviewUtils.test.ts` | `relativeTime`, `shortSource`, `formatBytes`, `formatMonthRange`, `HEAT_COLORS` |
| `rightSidebarTabs.test.tsx` | `RsDetailsTab`, `RsPreviewTab`, `RsRunsTab` empty/populated states and actions |
| `rightSidebarUtils.test.ts` | File grouping, finding-line maps, GitHub blob URLs |
| `settings.test.ts` | Settings/API-key persistence, per-scan LLM override building (effort → model + reasoning_effort) |

Conventions:
- Pure logic tests run in Node with Map-backed `localStorage`/`sessionStorage` stubs and zero network.
- Component tests declare `// @vitest-environment jsdom` and clean up after each test.
- Add tests here whenever behavior in `src/` changes.
