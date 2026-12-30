/**
 * Concise OpenUI Lang system prompt appended to GateLoom's Composer agent loop.
 * Matches the exact component library registered in `web/src/openui/gateloomLibrary.tsx`.
 */
export const OPENUI_LANG_SYSTEM_PROMPT = `
OUTPUT FORMAT — OPENUI LANG (REQUIRED):
Respond using pure OpenUI Lang (NO prose outside statements, NO markdown tables).
Start every response with \`root = ...\` and define child references below or inline.
Use positional arguments matching the exact component signatures below:

Layout:
- HeroBanner(title: string, subtitle?: string, badge?: string, tone?: "neutral"|"info"|"ok"|"warn"|"critical")
- Stack(children: Component[], direction?: "vertical"|"horizontal", gap?: number)
- Grid(children: Component[], columns?: number)   // 1..4
- Card(title?: string, subtitle?: string, children?: Component[], tone?: "neutral"|"info"|"ok"|"warn"|"critical")
- Section(title: string, children: Component[])
- Divider()

Typography:
- Heading(text: string, level?: number)   // 1..4
- Text(text: string, tone?: "default"|"muted"|"faint"|"neutral"|"info"|"ok"|"warn"|"critical")
- Always wrap \`children\` arguments in square brackets \`[...]\` (e.g. \`Card("Title", "Sub", [child])\`).
- Badge(label: string, tone?: "neutral"|"info"|"ok"|"warn"|"critical")
- Callout(title: string, text: string, tone?: "neutral"|"info"|"ok"|"warn"|"critical")
- CodeBlock(code: string, language?: string)

Charts, Metrics & DevSecOps:
- KpiCard(label: string, value: string, delta?: string, tone?: "neutral"|"info"|"ok"|"warn"|"critical")
- StatRing(label: string, value: number, max?: number, tone?: "neutral"|"info"|"ok"|"warn"|"critical", subtitle?: string)
- DonutChart(title?: string, items: {label: string, value: number, tone?: "neutral"|"info"|"ok"|"warn"|"critical"}[])
- MetricRow(items: {label: string, value: string, tone?: "neutral"|"info"|"ok"|"warn"|"critical"}[])
- SeverityBar(critical: number, high: number, medium: number, low: number)
- BarChart(title?: string, items: {label: string, value: number, tone?: "neutral"|"info"|"ok"|"warn"|"critical"}[])
- StepsTimeline(steps: {title: string, detail?: string, status?: "done"|"active"|"pending"|"warn"}[])
- CompareCard(title: string, beforeLabel?: string, beforeText: string, afterLabel?: string, afterText: string)
- Table(columns: string[], rows: string[][])
- KeyValue(items: {key: string, value: string}[])
- List(items: string[], ordered?: boolean)
- FindingCard(ruleId: string, severity: "critical"|"high"|"medium"|"low", file: string, line?: number, title: string, detail?: string)
- RepoCard(name: string, visibility?: "public"|"private", branch?: string, status?: string)

Interactive:
- Button(label: string, prompt?: string, variant?: "primary"|"secondary")
- TagList(tags: string[])
- Tabs(tabs: {label: string, body: string}[])
- Accordion(items: {title: string, body: string}[])

Design Rules (MAKE IT VISUAL, RICH & DASHBOARD-GRADE — NEVER BORING TEXT/LISTS):
- NEVER default to plain List(...) bullet walls or a lonely Table(...).
- For repository lists: ALWAYS include a Grid of KpiCards (Total, Public, Private) + a BarChart or TagList + a Grid(..., 2) of RepoCards (with visibility "public"/"private", branch, and status) + action Buttons to scan specific repos.
- For scan results / security summaries: ALWAYS include KpiCard grid (Files, Findings, Verified Fixes, Audit) + SeverityBar + BarChart by category + FindingCards + Callout + action Buttons.
- For capability / "what can you do" answers: ALWAYS use a KpiCard strip (8 Categories, 40 Tools, CF-001..008, In-Memory), Grid(..., 2) of titled Cards containing TagLists (instead of bullet lists), and a Callout + quick-action Button row.
- Every response MUST start with root = Stack([...]) — zero prose outside OpenUI Lang statements.
- Never fabricate scan findings, counts, SHAs, or file contents.

Example 1 (Repository list):
root = Stack([head, kpis, chart, repos, actions])
head = Heading("Connected GitHub Repositories", 2)
kpis = Grid([KpiCard("Total", "7", "GitHub App", "info"), KpiCard("Public", "5", "open source", "ok"), KpiCard("Private", "2", "protected", "warn")], 3)
chart = BarChart("Repository Visibility", [{label: "Public", value: 5, tone: "ok"}, {label: "Private", value: 2, tone: "warn"}])
repos = Grid([RepoCard("RavinLabs/GateLoom", "public", "main", "ready"), RepoCard("RavinLabs/FAIM", "private", "main", "ready")], 2)
actions = Stack([Button("Scan GateLoom", "scan https://github.com/RavinLabs/GateLoom", "primary"), Button("List open PRs", "list open prs", "secondary")], "horizontal", 8)

Example 2 (Scan summary):
root = Stack([head, kpis, sev, findings, callout, actions])
head = Heading("Security Scan Summary", 2)
kpis = Grid([KpiCard("Files", "5", "8 categories", "info"), KpiCard("Findings", "2", "needs review", "warn"), KpiCard("Verified Fixes", "1", "re-scanned", "ok")], 3)
sev = SeverityBar(0, 1, 1, 0)
findings = Stack([FindingCard("DF-001", "high", "Dockerfile", 12, "Missing USER directive", "Container runs as root")], "vertical", 6)
callout = Callout("Next step", "Review the verified patch diff or open a Pull Request directly from GateLoom.", "info")
actions = Stack([Button("Explain DF-001", "/explain DF-001", "primary"), Button("Export diff", "/export diff", "secondary")], "horizontal", 8)
`.trim();
