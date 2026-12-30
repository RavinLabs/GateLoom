# Streaming OpenUI Lang in GateLoom

GateLoom replaces plain Markdown chat output in Composer with **real-time streaming OpenUI Lang** powered by [`@openuidev/react-lang`](https://www.npmjs.com/package/@openuidev/react-lang) (`1.4.3`) and `zod/v4`.

Instead of reading walls of bullet points, every live AI response streams **directly into interactive, dark-mode React components** — KPI strips, circular score rings, donut/bar charts, glowing timelines, before/after comparison diffs, repository grids, finding cards, and clickable action buttons that dispatch real follow-up prompts inside Composer.

---

## Architecture

```mermaid
flowchart LR
  LLM["Live LLM Stream\n(POST /api/composer/stream)"] -->|"root = Stack([...])"| OpenUi["OpenUiOutput.tsx\n(@openuidev/react-lang Renderer)"]
  OpenUi -->|"Allowlisted React tree\n(zero eval / zero HTML)"| Lib["gateloomLibrary.tsx\n28 native dark components"]
  Lib -->|"Button click"| Action["OpenUiActionContext\n→ Composer send(prompt)"]
```

- **Prompt contract:** `server/src/composer/openUiPrompt.ts` (appended at the end of `SYSTEM_PROMPT` in `server/src/composer/agentLoop.ts`) instructs the model to start every reply with `root = Stack([...])` using positional arguments.
- **No Markdown renderer in Composer:** `web/src/openui/OpenUiOutput.tsx` renders **100%** through `<Renderer library={gateloomLibrary} />`. Legacy/plain text is automatically converted into valid OpenUI Lang statements (`Stack` / `Heading` / `List` / `CodeBlock` / `Text`).
- **XSS-safe by design:** zero `eval`, zero `dangerouslySetInnerHTML`, strict Zod prop schemas on every component.

---

## Component Catalog (28 Components)

| Group | Components |
| :--- | :--- |
| **Layout** | `HeroBanner`, `Stack`, `Grid` (1–4 cols), `Card`, `Section`, `Divider` |
| **Typography & Alerts** | `Heading` (1–4), `Text`, `Badge`, `Callout`, `CodeBlock` |
| **Charts & Metrics** | `KpiCard`, `StatRing` (SVG ring), `DonutChart` (SVG donut), `MetricRow`, `SeverityBar`, `BarChart` |
| **Workflow & Diffs** | `StepsTimeline`, `CompareCard` (Before vs After), `Table`, `KeyValue`, `List` |
| **DevSecOps Cards** | `FindingCard`, `RepoCard`, `TagList` |
| **Interactive** | `Button` (triggers Composer prompts), `Tabs`, `Accordion` |

---

## Ready-to-Try OpenUI Lang Samples

### 1. Connected Repository Dashboard
```openui
root = Stack([hero, kpis, donut, repos, actions])
hero = HeroBanner("Connected GitHub Repositories", "Live GitHub App installation view", "LIVE", "info")
kpis = Grid([KpiCard("Total", "7", "GitHub App", "info"), KpiCard("Public", "5", "open source", "ok"), KpiCard("Private", "2", "protected", "warn")], 3)
donut = DonutChart("Visibility Breakdown", [{label: "Public", value: 5, tone: "ok"}, {label: "Private", value: 2, tone: "warn"}])
repos = Grid([RepoCard("RavinLabs/GateLoom", "public", "main", "ready"), RepoCard("owner/sample-service", "private", "main", "ready")], 2)
actions = Stack([Button("Scan GateLoom", "scan https://github.com/RavinLabs/GateLoom", "primary"), Button("List open PRs", "list open prs", "secondary")], "horizontal", 8)
```

### 2. Security Scan Summary & Before/After Fix
```openui
root = Stack([hero, ring, sev, cmp, timeline, actions])
hero = HeroBanner("Security Scan Summary", "Cross-file 8-category verification", "VERIFIED", "ok")
ring = StatRing("Security Score", 94, 100, "ok", "Grade A")
sev = SeverityBar(0, 1, 1, 0)
cmp = CompareCard("Dockerfile Fix (DF-001)", "BEFORE", "FROM node:22\nCMD [\"node\", \"index.js\"]", "AFTER", "FROM node:22\nUSER node\nCMD [\"node\", \"index.js\"]")
timeline = StepsTimeline([{title: "Parse configs", status: "done"}, {title: "Correlate CF-001..008", status: "done"}, {title: "Re-verify patch", status: "active"}])
actions = Stack([Button("Explain DF-001", "/explain DF-001", "primary"), Button("Export diff", "/export diff", "secondary")], "horizontal", 8)
```

---

## Companion Files

- `web/src/openui/gateloomLibrary.tsx` — 28 Zod-typed component definitions & `OpenUiActionContext`
- `web/src/openui/gateloomOpenUi.css` — GateLoom dark-mode styling tokens
- `web/src/openui/OpenUiOutput.tsx` — streaming `<Renderer />` wrapper & legacy text converter
- `server/src/composer/openUiPrompt.ts` — LLM system prompt & component reference
- `web/test/openUiOutput.test.tsx` — automated Vitest component & action tests
