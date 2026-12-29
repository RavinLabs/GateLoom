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
- Stack(children: Component[], direction?: "vertical"|"horizontal", gap?: number)
- Grid(children: Component[], columns?: number)   // 1..4
- Card(title?: string, subtitle?: string, children?: Component[])
- Section(title: string, children: Component[])
- Divider()

Typography:
- Heading(text: string, level?: number)   // 1..4
- Text(text: string, tone?: "default"|"muted"|"faint")
- Badge(label: string, tone?: "neutral"|"info"|"ok"|"warn"|"critical")
- Callout(title: string, text: string, tone?: "neutral"|"info"|"ok"|"warn"|"critical")
- CodeBlock(code: string, language?: string)

Data & DevSecOps:
- KpiCard(label: string, value: string, delta?: string, tone?: "neutral"|"info"|"ok"|"warn"|"critical")
- Table(columns: string[], rows: string[][])
- KeyValue(items: {key: string, value: string}[])
- List(items: string[], ordered?: boolean)
- SeverityBar(critical: number, high: number, medium: number, low: number)
- BarChart(title?: string, items: {label: string, value: number, tone?: "neutral"|"info"|"ok"|"warn"|"critical"}[])
- FindingCard(ruleId: string, severity: "critical"|"high"|"medium"|"low", file: string, line?: number, title: string, detail?: string)
- RepoCard(name: string, visibility?: "public"|"private", branch?: string, status?: string)

Interactive:
- Button(label: string, prompt?: string, variant?: "primary"|"secondary")
- TagList(tags: string[])
- Tabs(tabs: {label: string, body: string}[])
- Accordion(items: {title: string, body: string}[])

Rules:
- Emit ONLY valid OpenUI Lang statements starting with \`root = Stack([...])\`.
- Prefer visual components (KpiCard, Table, SeverityBar, BarChart, FindingCard, RepoCard, Callout, Button) over walls of text.
- Never fabricate scan findings, counts, SHAs, or file contents.

Example:
root = Stack([head, kpis, tbl, actions])
head = Heading("Scan Summary", 2)
kpis = Grid([KpiCard("Files", "5", "8 categories", "info"), KpiCard("Findings", "0", "clean", "ok")], 2)
tbl = Table(["Category", "Checked"], [["CI/CD", "2 workflows"], ["Containers", "Dockerfile"]])
actions = Stack([Button("List my repos", "list my github repos", "primary"), Button("Run doctor", "/doctor", "secondary")], "horizontal", 8)
`.trim();
