# web/test/

Frontend unit tests (Vitest, Node environment — pure logic modules only, no DOM rendering).

```bash
npm test   # vitest run
```

| File | Covers |
|---|---|
| `modelCatalog.test.ts` | Per-model capability auto-detection, effort clamping, API effort mapping, slot routing |
| `settings.test.ts` | Settings/API-key persistence, per-scan LLM override building (effort → model + reasoning_effort) |
| `composerSessions.test.ts` | Session persistence round-trip in localStorage, legacy-message backfill (id/sessionId/ts), titles, transcript export |
| `rightSidebarUtils.test.ts` | File grouping, finding-line maps, GitHub blob URLs |
| `contextStats.test.ts` | Context token estimation categories + formatting |

Conventions: storage is stubbed per-test (Map-backed localStorage/sessionStorage); no network, no component rendering.
Add tests here whenever pure logic in `src/` (settings, catalog, sessions, utils, stats) changes behavior.
