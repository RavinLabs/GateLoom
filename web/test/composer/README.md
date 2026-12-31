# web/test/composer/

Tests for Composer sessions, context estimation, queues, exports, interactive questions, and OpenUI Lang rendering.

| File | Covers |
|---|---|
| `composerQuestionCard.test.tsx` | `gateloom_ask_user` MCQ + custom answer card |
| `composerQueue.test.tsx` | Steer & Queue bar interactions and ordering |
| `composerSessions.test.ts` | Session normalization, persistence, and titles |
| `contextStats.test.ts` | Token estimation and context-meter buckets |
| `messageExport.test.ts` | Markdown copy/download and PDF export helpers |
| `openUiOutput.test.tsx` | OpenUI Lang streaming renderer and error handling |
