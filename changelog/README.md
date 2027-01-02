# GateLoom Changelog

Versioned release notes for **GateLoom**, organized one markdown file per milestone. Every entry references real commits on `main` and real observed verification outputs.

| Version | Date | Summary | File |
| :--- | :--- | :--- | :--- |
| **`Unreleased`** | — | Pending changes for next release | [UNRELEASED.md](./UNRELEASED.md) |
| **`v0.95.10`** | 2027-01-02 | fix(desktop): render rounded-square window corners when unmaximized on Linux | [v0.95.10.md](./v0.95.10.md) |
| **`v0.95.9`** | 2027-01-02 | fix(desktop): show hidden tray window on second-instance relaunch | [v0.95.9.md](./v0.95.9.md) |
| **`v0.95.8`** | 2027-01-01 | fix(ci): pass -R repo flag to gh release download in desktop smoke tests | [v0.95.8.md](./v0.95.8.md) |
| **`v0.95.7`** | 2027-01-01 | chore(desktop): set AppStream display name to GateLoom Desktop | [v0.95.7.md](./v0.95.7.md) |
| **`v0.95.6`** | 2027-01-01 | ci(desktop): add cross-platform smoke-test workflow for Linux, Windows & macOS releases | [v0.95.6.md](./v0.95.6.md) |
| **`v0.95.5`** | 2027-01-01 | fix(desktop): package updater.cjs in app.asar so packaged app launches | [v0.95.5.md](./v0.95.5.md) |
| **`v0.95.4`** | 2027-01-01 | chore(gitignore): ignore local YouTube video thumbnails | [v0.95.4.md](./v0.95.4.md) |
| **`v0.95.3`** | 2027-01-01 | chore(assets): organize media docs, harden .gitignore/.dockerignore for heavy binaries | [v0.95.3.md](./v0.95.3.md) |
| **`v0.95.2`** | 2026-12-31 | docs,site: add end-to-end Web/Desktop/CLI/TUI install guide and Home getting-started sec | [v0.95.2.md](./v0.95.2.md) |
| **`v0.95.1`** | 2026-12-31 | refactor: organize web/src, web/test, server/src, cli, and scanner with READMEs, sync do | [v0.95.1.md](./v0.95.1.md) |
| **`v0.95.0`** | 2026-12-31 | feat(site): publish 100% live 1080p v9 product demo video | [v0.95.0.md](./v0.95.0.md) |
| **`v0.94.0`** | 2026-12-31 | feat(site): publish 1080p v8 full-product demo (4-subagent swarm + default 2x/2.5x/3x) | [v0.94.0.md](./v0.94.0.md) |
| **`v0.93.1`** | 2026-12-31 | chore(site): publish full 1080p v7 demo video covering all GateLoom views (no stuck wait | [v0.93.1.md](./v0.93.1.md) |
| **`v0.93.0`** | 2026-12-31 | feat(site): auto-detect OS/arch and show recommended + all desktop builds | [v0.93.0.md](./v0.93.0.md) |
| **`v0.92.3`** | 2026-12-31 | fix(site): bump demo video cache-bust query string from v=5 to v=6 | [v0.92.3.md](./v0.92.3.md) |
| **`v0.92.1`** | 2026-12-31 | fix(ui): align Agents working dock directly above Composer input box | [v0.92.1.md](./v0.92.1.md) |
| **`v0.92.0`** | 2026-12-31 | feat(ui): add copy button to user prompt bubbles | [v0.92.0.md](./v0.92.0.md) |
| **`v0.90.4`** | 2026-12-31 | fix(agent): run tool-free final synthesis on loop guard and add JS-SPA hint in web_fetch | [v0.90.4.md](./v0.90.4.md) |
| **`v0.90.3`** | 2026-12-31 | fix(ui): add /compact to web slash menu and render Markdown tables cleanly in subagent r | [v0.90.3.md](./v0.90.3.md) |
| **`v0.90.2`** | 2026-12-31 | fix(composer): return clean ok/0-findings for empty or README-only repos in scan tools | [v0.90.2.md](./v0.90.2.md) |
| **`v0.90.1`** | 2026-12-31 | fix(llm): match dated model snapshot IDs (e.g. -20250514) against models.dev catalog | [v0.90.1.md](./v0.90.1.md) |
| **`v0.90.0`** | 2026-12-31 | feat(llm): persist learned runtime limits, auto-sync models.dev on boot, and stream llm: | [v0.90.0.md](./v0.90.0.md) |
| **`v0.89.1`** | 2026-12-31 | docs: sync README, composer docs, and landing page to v0.88.1 (models.dev catalog, runti | [v0.89.1.md](./v0.89.1.md) |
| **`v0.89.0`** | 2026-12-31 | feat(llm): add cached models.dev metadata catalog and runtime serving-limit learning | [v0.89.0.md](./v0.89.0.md) |
| **`v0.88.1`** | 2026-12-31 | fix: preserve provider model context and reasoning metadata | [v0.88.1.md](./v0.88.1.md) |
| **`v0.88.0`** | 2026-12-31 | fix: scope and optimize composer context accounting | [v0.88.0.md](./v0.88.0.md) |
| **`v0.87.0`** | 2026-12-30 | feat(browser): add headless web search/fetch/crawl tools and drop base64 screenshots fro | [v0.87.0.md](./v0.87.0.md) |
| **`v0.86.0`** | 2026-12-30 | feat(github): add gateloom_github_commit_file (works on empty repos) and fix App token r | [v0.86.0.md](./v0.86.0.md) |
| **`v0.85.3`** | 2026-12-30 | fix(composer): remove fake greeting fallback and surface real upstream LLM errors | [v0.85.3.md](./v0.85.3.md) |
| **`v0.85.2`** | 2026-12-30 | fix(composer): never misparse owner/repo slugs as local POSIX paths | [v0.85.2.md](./v0.85.2.md) |
| **`v0.85.1`** | 2026-12-30 | docs(site): sync 49 tools, nested parallel subagents, and auto-updater on Features and D | [v0.85.1.md](./v0.85.1.md) |
| **`v0.85.0`** | 2026-12-30 | feat(updater,site): add gateloom update CLI cmd, Markdown release notes, and Download pa | [v0.85.0.md](./v0.85.0.md) |
| **`v0.84.0`** | 2026-12-30 | feat(updater): add SHA-256 desktop auto-updater, TitleBar icon, Settings Updates tab, an | [v0.84.0.md](./v0.84.0.md) |
| **`v0.83.0`** | 2026-12-30 | fix(openui): accept optional 4th tone argument on Card | [v0.83.0.md](./v0.83.0.md) |
| **`v0.82.2`** | 2026-12-30 | docs,site: sync v0.82.0 metrics (49 tools, 251 server / 91 web tests, 2.8x nested parall | [v0.82.2.md](./v0.82.2.md) |
| **`v0.82.1`** | 2026-12-30 | fix(composer): pin Agents working bar in fixed-height slot above input with GPU transiti | [v0.82.1.md](./v0.82.1.md) |
| **`v0.82.0`** | 2026-12-30 | feat(composer): group parallel subagents under collapsible gateloom_spawn_subagents tile | [v0.82.0.md](./v0.82.0.md) |
| **`v0.81.0`** | 2026-12-30 | feat(composer): clean Markdown subagent reports, interleaved timeline parts, and collaps | [v0.81.0.md](./v0.81.0.md) |
| **`v0.80.2`** | 2026-12-30 | fix(composer): auto-complete leftover in_progress steps and replace aria-hidden with ine | [v0.80.2.md](./v0.80.2.md) |
| **`v0.80.1`** | 2026-12-30 | fix(openui): accept single-component children and semantic tones on Text | [v0.80.1.md](./v0.80.1.md) |
| **`v0.80.0`** | 2026-12-30 | test(composer): add mixed parallel/serial and nested subagent parallel tool tests | [v0.80.0.md](./v0.80.0.md) |
| **`v0.79.0`** | 2026-12-30 | feat(composer): add live steps checklist, unified file diffs, rich terminal, and Review  | [v0.79.0.md](./v0.79.0.md) |
| **`v0.78.5`** | 2026-12-30 | fix(composer,server): guarantee agentId/fallback reply on exit and prevent stale asset M | [v0.78.5.md](./v0.78.5.md) |
| **`v0.78.4`** | 2026-12-30 | fix(composer): alias github_list_prs/actions, inline narration, show tool args/terminal  | [v0.78.4.md](./v0.78.4.md) |
| **`v0.78.3`** | 2026-12-30 | fix(composer): define missing .spin keyframe so Working/Tool/Subagent spinners animate | [v0.78.3.md](./v0.78.3.md) |
| **`v0.78.2`** | 2026-12-30 | chore(license): relicense GateLoom from MIT to Apache-2.0 with NOTICE | [v0.78.2.md](./v0.78.2.md) |
| **`v0.78.1`** | 2026-12-30 | docs: sync README version badge and POWER_USER_SECURITY_SUITE.md to v0.77.0 and 48 Compo | [v0.78.1.md](./v0.78.1.md) |
| **`v0.77.0`** | 2026-12-30 | feat(web): sync browser URL with active view (/app/<view>) and support deep links | [v0.77.0.md](./v0.77.0.md) |
| **`v0.76.0`** | 2026-12-30 | feat(tui): show live parallel subagent progress events in terminal TUI | [v0.76.0.md](./v0.76.0.md) |
| **`v0.75.2`** | 2026-12-30 | docs: save verified parallel-subagent smoke test results and v6 demo video plan | [v0.75.2.md](./v0.75.2.md) |
| **`v0.75.1`** | 2026-12-30 | docs,site: sync to v0.74.0 (48 Composer tools, 6 parallel subagents, agentId Trace/Traje | [v0.75.1.md](./v0.75.1.md) |
| **`v0.75.0`** | 2026-12-30 | feat(trace): wire unique agentId/parentAgentId across Composer, subagents, DB persistenc | [v0.75.0.md](./v0.75.0.md) |
| **`v0.74.0`** | 2026-12-30 | feat(composer): cap parallel subagents at 6 per call with full 47-tool access and autono | [v0.74.0.md](./v0.74.0.md) |
| **`v0.73.0`** | 2026-12-30 | feat(composer): add parallel subagents (gateloom_spawn_subagents) with inline collapsibl | [v0.73.0.md](./v0.73.0.md) |
| **`v0.72.0`** | 2026-12-30 | feat(composer): keep Thinking collapsed with animated single-line live preview | [v0.72.0.md](./v0.72.0.md) |
| **`v0.71.2`** | 2026-12-30 | fix(composer): anchor Callable Agent Tools popover left to stop sidebar clipping; feat(s | [v0.71.2.md](./v0.71.2.md) |
| **`v0.71.1`** | 2026-12-30 | docs,site: sync README/Composer docs/Docs/Roadmap to v0.70.3, 240 tests, 47 tools, uncap | [v0.71.1.md](./v0.71.1.md) |
| **`v0.71.0`** | 2026-12-30 | feat(composer): remove hard timeout/round/output caps; add smart identical-call loop gua | [v0.71.0.md](./v0.71.0.md) |
| **`v0.70.3`** | 2026-12-30 | fix(composer): raise agent step timeout to 60s, cap tool output, guard SSE read; feat(si | [v0.70.3.md](./v0.70.3.md) |
| **`v0.70.2`** | 2026-12-30 | fix(site): cache-bust Cloudflare 4h media cache for demo.webm and demo-poster.jpg (?v=3) | [v0.70.2.md](./v0.70.2.md) |
| **`v0.70.1`** | 2026-12-30 | fix(composer): stop repeating 400 session PUT & align card prompt; feat(site): 1600x900  | [v0.70.1.md](./v0.70.1.md) |
| **`v0.70.0`** | 2026-12-30 | feat(site): expand real demo video to 90s with 3 live Composer prompts and 47-tool drawe | [v0.70.0.md](./v0.70.0.md) |
| **`v0.69.0`** | 2026-12-30 | feat(site): replace mockup with real recorded 45s GateLoom app demo video and chaptered  | [v0.69.0.md](./v0.69.0.md) |
| **`v0.68.0`** | 2026-12-30 | feat(site): add interactive 60fps Framer Motion product walkthrough under Hero with Comp | [v0.68.0.md](./v0.68.0.md) |
| **`v0.67.1`** | 2026-12-30 | docs,site: sync README (90/90 web tests), AUTH_AND_SAAS.md (v0.66.0 session hardening +  | [v0.67.1.md](./v0.67.1.md) |
| **`v0.67.0`** | 2026-12-30 | feat(auth,desktop): sliding 90d session renewal, Active Devices manager, Electron safeSt | [v0.67.0.md](./v0.67.0.md) |
| **`v0.66.0`** | 2026-12-30 | test(web): sync McpPanel heading regex and useLiveEvents scan:saved summary fixture | [v0.66.0.md](./v0.66.0.md) |
| **`v0.65.0`** | 2026-12-30 | feat(deploy): serve marketing site at / and web app at /app when GATELOOM_SERVE_SITE=1 | [v0.65.0.md](./v0.65.0.md) |
| **`v0.64.0`** | 2026-12-30 | feat(cli,tui,auth): gh-style browser OAuth login with loopback callback + one-time hando | [v0.64.0.md](./v0.64.0.md) |
| **`v0.63.0`** | 2026-12-30 | fix(test): preserve TUI slash menu order and isolate Trivy fallback test from host PATH | [v0.63.0.md](./v0.63.0.md) |
| **`v0.62.0`** | 2026-12-30 | feat(security): custom .gateloom/rules.yml org policy DSL + CI runner hardening generato | [v0.62.0.md](./v0.62.0.md) |
| **`v0.61.0`** | 2026-12-30 | feat(security): supply-chain behavioral analysis + polyglot SAST (44 Composer / 23 MCP / | [v0.61.0.md](./v0.61.0.md) |
| **`v0.60.0`** | 2026-12-30 | feat(reachability): AST dependency reachability for OSV-CVE findings (42 Composer / 21 M | [v0.60.0.md](./v0.60.0.md) |
| **`v0.59.0`** | 2026-12-30 | feat(pr-gate): native GitHub PR Check Runs with inline annotations, delta filtering, sti | [v0.59.0.md](./v0.59.0.md) |
| **`v0.58.2`** | 2026-12-30 | ui(overview): wrap Repository coverage badge into individual micro-pills to prevent over | [v0.58.2.md](./v0.58.2.md) |
| **`v0.58.1`** | 2026-12-30 | fix(runtime,mcp): content-signature exposed-endpoint checks and forgiving gateloom_expla | [v0.58.1.md](./v0.58.1.md) |
| **`v0.58.0`** | 2026-12-30 | fix(cli,mcp,test): recursive AST SAST walker, dynamic MCP version, clean stderr, approva | [v0.58.0.md](./v0.58.0.md) |
| **`v0.57.2`** | 2026-12-29 | docs+site: add OpenUI Lang guide with samples, update READMEs, and feature on landing si | [v0.57.2.md](./v0.57.2.md) |
| **`v0.57.1`** | 2026-12-29 | ui(composer): remove duplicate sessions chip row and move Export icon to top bar | [v0.57.1.md](./v0.57.1.md) |
| **`v0.57.0`** | 2026-12-29 | feat(openui): add HeroBanner, StatRing, DonutChart, StepsTimeline, CompareCard, and Metr | [v0.57.0.md](./v0.57.0.md) |
| **`v0.56.0`** | 2026-12-29 | feat(openui): dashboard-grade OpenUI prompt rules + colored RepoCard badges | [v0.56.0.md](./v0.56.0.md) |
| **`v0.55.0`** | 2026-12-29 | feat(composer): enforce 100% OpenUI Lang rendering (remove MarkdownText fallback) | [v0.55.0.md](./v0.55.0.md) |
| **`v0.54.0`** | 2026-12-29 | feat(composer): integrate real streaming @openuidev/react-lang OpenUI Lang end-to-end | [v0.54.0.md](./v0.54.0.md) |
| **`v0.53.6`** | 2026-12-29 | ui(composer): collapse finished Thinking/tool tiles into animated Worked-for row | [v0.53.6.md](./v0.53.6.md) |
| **`v0.53.5`** | 2026-12-29 | fix(composer): render GFM tables (incl. streaming partial rows), hr, h4-h6, and striketh | [v0.53.5.md](./v0.53.5.md) |
| **`v0.53.4`** | 2026-12-29 | chore(hygiene): ignore .env.* and SQLite db/wal/shm files in git and Docker | [v0.53.4.md](./v0.53.4.md) |
| **`v0.53.3`** | 2026-12-29 | site: update 27 live tools, 8-category copy, Composer v2 card, and docs link | [v0.53.3.md](./v0.53.3.md) |
| **`v0.53.2`** | 2026-12-29 | refactor: extract useComposerQueue hook and applyMenuInsert helper for LOC headroom | [v0.53.2.md](./v0.53.2.md) |
| **`v0.53.1`** | 2026-12-29 | docs: document 4x4 Loom-Orbit grid, Steer & Queue, composer_sessions SSE, and exact Cont | [v0.53.1.md](./v0.53.1.md) |
| **`v0.53.0`** | 2026-12-29 | feat(composer): live SSE session sync, delete tab cleanup, Ctrl+Enter steer, liveUsage w | [v0.53.0.md](./v0.53.0.md) |
| **`v0.52.1`** | 2026-12-29 | fix(context): exact timeline/header math, zero empty phantoms, live tool meta, dynamic m | [v0.52.1.md](./v0.52.1.md) |
| **`v0.52.0`** | 2026-12-29 | feat(composer): add per-session Steer & Queue system with drag-and-drop reorder | [v0.52.0.md](./v0.52.0.md) |
| **`v0.51.2`** | 2026-12-29 | ui(composer): upgrade running status indicator to bespoke 4x4 Loom-Orbit matrix | [v0.51.2.md](./v0.51.2.md) |
| **`v0.51.1`** | 2026-12-29 | ui(composer): add animated 3x3 pixel-grid status indicators on tabs, history, and send b | [v0.51.1.md](./v0.51.1.md) |
| **`v0.51.0`** | 2026-12-29 | feat(composer): isolate parallel multi-tab sessions and add cross-session retrieval tool | [v0.51.0.md](./v0.51.0.md) |
| **`v0.50.1`** | 2026-12-29 | ui(composer): rounded-square History toggle icon before tabs with smooth slide drawer | [v0.50.1.md](./v0.50.1.md) |
| **`v0.50.0`** | 2026-12-29 | feat(composer): multi-session top tab bar with open/switch/close tabs synced with Histor | [v0.50.0.md](./v0.50.0.md) |
| **`v0.49.1`** | 2026-12-29 | ui(composer): dock Session History as persistent vertical side drawer with time groups | [v0.49.1.md](./v0.49.1.md) |
| **`v0.49.0`** | 2026-12-29 | feat(browser): enable isolated Electron webview surfing and add Audit/Live sliding toggl | [v0.49.0.md](./v0.49.0.md) |
| **`v0.48.0`** | 2026-12-29 | feat(composer): tenant-isolated enc:v2 SQLite session history, copyable sessionId, and s | [v0.48.0.md](./v0.48.0.md) |
| **`v0.47.1`** | 2026-12-29 | fix(ui): align right sidebar icon rail width so active button fits cleanly inside pill | [v0.47.1.md](./v0.47.1.md) |
| **`v0.46.0`** | 2026-12-29 | feat(cli): dynamic package version in TUI, universal help tagline, and header-scan comma | [v0.46.0.md](./v0.46.0.md) |
| **`v0.45.2`** | 2026-12-29 | fix(sidebar): show Log out button for OAuth/Admin session users and call /api/auth/logou | [v0.45.2.md](./v0.45.2.md) |
| **`v0.45.1`** | 2026-12-29 | ui(overview): align Scanned Files and Agent Swarm into fixed grids with role filters | [v0.45.1.md](./v0.45.1.md) |
| **`v0.45.0`** | 2026-12-29 | feat(overview): show Private/Public pills, branch, counts, and filter tabs on repo cards | [v0.45.0.md](./v0.45.0.md) |
| **`v0.44.0`** | 2026-12-29 | feat(overview): keep Connected GitHub Repos strip visible and polish charts/labels/discl | [v0.44.0.md](./v0.44.0.md) |
| **`v0.43.1`** | 2026-12-29 | site: update AmbientBackdrop ticker from CF-001..CF-003 to CF-001..CF-008 | [v0.43.1.md](./v0.43.1.md) |
| **`v0.42.3`** | 2026-12-29 | site: add single-container Docker stack notes and loopback latency benchmark table | [v0.42.3.md](./v0.42.3.md) |
| **`v0.42.2`** | 2026-12-29 | security: harden scrypt2, TOTP replay, SSRF LLM guards, proxy Secure cookies, and update | [v0.42.2.md](./v0.42.2.md) |
| **`v0.42.1`** | 2026-12-29 | fix(security): enforce enc:v2 tenant-AAD encryption, Composer tenantId isolation, and de | [v0.42.1.md](./v0.42.1.md) |
| **`v0.42.0`** | 2026-12-29 | feat: add 7 browser agent tools, live Scan Activity chart, and update site/docs | [v0.42.0.md](./v0.42.0.md) |
| **`v0.41.0`** | 2026-12-29 | feat: add tenant-scoped SSE, AES-256-GCM encryption, quotas, GitHub App tools, and docs | [v0.41.0.md](./v0.41.0.md) |
| **`v0.40.0`** | 2026-12-29 | feat: add CF-004..008 chains, GitHub App PR creation, 8-category UI, and Level 2 browser | [v0.40.0.md](./v0.40.0.md) |
| **`v0.39.0`** | 2026-12-29 | feat: upgrade Super Admin console, universal scanner tests, and site copy | [v0.39.0.md](./v0.39.0.md) |
| **`v0.38.1`** | 2026-12-29 | docs: update root README with 8-category scanner, GitHub App, Secure Browser, and Univer | [v0.38.1.md](./v0.38.1.md) |
| **`v0.38.0`** | 2026-12-29 | feat(web): upgrade Right Sidebar Browser with full toolbar, zoom, history, Home, and ove | [v0.38.0.md](./v0.38.0.md) |
| **`v0.37.0`** | 2026-12-29 | feat: add Admin Level 2 browser toggle, 8-category local collector, and live view reload | [v0.37.0.md](./v0.37.0.md) |
| **`v0.36.0`** | 2026-12-29 | feat: add 8-category universal scanner, SSRF-safe live URL header auditor, and Right Sid | [v0.36.0.md](./v0.36.0.md) |
| **`v0.35.2`** | 2026-12-29 | chore: remove dead ComposerSidebar/KpiGrid, guard remaining gh CLI calls, and clean stal | [v0.35.2.md](./v0.35.2.md) |
| **`v0.35.0`** | 2026-12-29 | feat(web): replace dead No-scan-yet box with live GitHub App Overview dashboard | [v0.35.0.md](./v0.35.0.md) |
| **`v0.34.2`** | 2026-12-29 | fix(server): remove legacy runs.json auto-import from RunStore to prevent ghost scans | [v0.34.2.md](./v0.34.2.md) |
| **`v0.34.1`** | 2026-12-29 | fix(web): use stable data URIs for Image/SVG preview and avoid blob URL revocation race | [v0.34.1.md](./v0.34.1.md) |
| **`v0.34.0`** | 2026-12-29 | feat(web): add client-side chain verification, stage counts, CSV export, and hash copy t | [v0.34.0.md](./v0.34.0.md) |
| **`v0.33.1`** | 2026-12-29 | fix(server): remove host gh CLI auto-detection from System doctor and agent tools | [v0.33.1.md](./v0.33.1.md) |
| **`v0.33.0`** | 2026-12-29 | test(server): match oversize preview test size to 500KB text limit | [v0.33.0.md](./v0.33.0.md) |
| **`v0.32.1`** | 2026-12-29 | fix(web): make Blast-Radius Graph fill full viewport width and height | [v0.32.1.md](./v0.32.1.md) |
| **`v0.32.0`** | 2026-12-29 | fix(web): fix Blast-Radius Graph hidden-mount fitView, dynamic viewport height, and insp | [v0.32.0.md](./v0.32.0.md) |
| **`v0.31.0`** | 2026-12-29 | feat(nav): move GitHub/Local mode switch to Sidebar below logo (Electron only, locked to | [v0.31.0.md](./v0.31.0.md) |
| **`v0.30.0`** | 2026-12-29 | feat(files): persist selected repo/folders across tabs, full-height tree, inline filter, | [v0.30.0.md](./v0.30.0.md) |
| **`v0.29.1`** | 2026-12-29 | fix(ci): eliminate same-ms timestamp race in tuiOverlays test and run CI with --test-con | [v0.29.1.md](./v0.29.1.md) |
| **`v0.29.0`** | 2026-12-29 | feat(security): share isLocalAllowed() lockdown and wire Composer + /api/scans to GitHub | [v0.29.0.md](./v0.29.0.md) |
| **`v0.28.2`** | 2026-12-29 | fix(profile): remove accidental duplicate linkedApp block inside avatar ternary | [v0.28.2.md](./v0.28.2.md) |
| **`v0.28.1`** | 2026-12-29 | fix(profile): show linked GitHub App account & repo count even during Super Admin sessio | [v0.28.1.md](./v0.28.1.md) |
| **`v0.28.0`** | 2026-12-29 | ui(admin): replace native plan select with dark rounded-square CustomSelect | [v0.28.0.md](./v0.28.0.md) |
| **`v0.27.1`** | 2026-12-29 | chore(settings): remove unused workspace and theme dropdowns from Profile & General | [v0.27.1.md](./v0.27.1.md) |
| **`v0.27.0`** | 2026-12-29 | feat(profile): add unified GitHub Account card, isolate masked Admin Account card, fix s | [v0.27.0.md](./v0.27.0.md) |
| **`v0.26.0`** | 2026-12-29 | feat(github): disable host gh CLI in SaaS mode and replace Settings gh panel with clean  | [v0.26.0.md](./v0.26.0.md) |
| **`v0.25.0`** | 2026-12-29 | feat(github-app): auto-detect user installations on login and polish Vercel-style repo s | [v0.25.0.md](./v0.25.0.md) |
| **`v0.24.0`** | 2026-12-29 | feat(auth): press Enter on admin password box to focus TOTP input | [v0.24.0.md](./v0.24.0.md) |
| **`v0.23.0`** | 2026-12-29 | feat(auth): minimal dark OTP email template with 6 digit tiles and one-click magic link | [v0.23.0.md](./v0.23.0.md) |
| **`v0.22.0`** | 2026-12-29 | feat(admin): add Super Admin Console with user suspend/plan/delete, audit logs & metadat | [v0.22.0.md](./v0.22.0.md) |
| **`v0.21.6`** | 2026-12-29 | docs & test: add 401 fetchScans regression test and sync docs/READMEs | [v0.21.6.md](./v0.21.6.md) |
| **`v0.21.5`** | 2026-12-29 | fix(ui): sync Sidebar version pill live from /api/health instead of hardcoded v0.1 | [v0.21.5.md](./v0.21.5.md) |
| **`v0.21.4`** | 2026-12-29 | fix(auth): remove confusing Server URL input on Electron Welcome screen | [v0.21.4.md](./v0.21.4.md) |
| **`v0.21.3`** | 2026-12-29 | style(ui): use crisp rounded-square 8px radius on right icon rail | [v0.21.3.md](./v0.21.3.md) |
| **`v0.21.2`** | 2026-12-29 | fix(layout): subtract --titlebar-h from .center-col to eliminate outer scrollbar & enabl | [v0.21.2.md](./v0.21.2.md) |
| **`v0.21.1`** | 2026-12-29 | fix(web): prevent blank screen on 401 /api/scans and suppress OAuth notice flash | [v0.21.1.md](./v0.21.1.md) |
| **`v0.21.0`** | 2026-12-29 | feat(server): add zero-dependency .env loader for local and VPS runs | [v0.21.0.md](./v0.21.0.md) |
| **`v0.20.2`** | 2026-12-29 | chore(env): add complete placeholder .env.example and site/.env.example | [v0.20.2.md](./v0.20.2.md) |
| **`v0.20.1`** | 2026-12-29 | style(auth): redesign Welcome & GitHub Sign-in screen with balanced native desktop cards | [v0.20.1.md](./v0.20.1.md) |
| **`v0.19.0`** | 2026-12-29 | feat(auth): add GitHub OAuth, SQLite users/sessions/audit_events, WelcomeScreen, site Si | [v0.19.0.md](./v0.19.0.md) |
| **`v0.18.1`** | 2026-12-28 | fix(site): unify background and add loom motion | [v0.18.1.md](./v0.18.1.md) |
| **`v0.18.0`** | 2026-12-28 | feat(site): rebuild GateLoom project website | [v0.18.0.md](./v0.18.0.md) |
| **`v0.17.1`** | 2026-12-28 | fix(site): add critical marketing content to initial HTML for immediate visibility | [v0.17.1.md](./v0.17.1.md) |
| **`v0.17.0`** | 2026-12-28 | docs(site): add end-to-end README and site docs folder | [v0.17.0.md](./v0.17.0.md) |
| **`v0.16.0`** | 2026-12-28 | feat(desktop): decouple standalone CLI/TUI from Electron desktop installer | [v0.16.0.md](./v0.16.0.md) |
| **`v0.15.0`** | 2026-12-28 | style(composer): redesign callable tools popover with search, category tabs & cards | [v0.15.0.md](./v0.15.0.md) |
| **`v0.14.0`** | 2026-12-28 | feat: add Origin guard, rate limiter, structured JSON logs, X-Request-Id & Playwright E2 | [v0.14.0.md](./v0.14.0.md) |
| **`v0.13.0`** | 2026-12-28 | docs: add Mermaid sequence/architecture diagrams, bundle chart, and update ENGINEERING c | [v0.13.0.md](./v0.13.0.md) |
| **`v0.11.0`** | 2026-12-28 | feat(desktop): add custom frameless GateLoom title bar with native window controls | [v0.11.0.md](./v0.11.0.md) |
| **`v0.10.1`** | 2026-12-28 | fix(workspace): never auto-assign a local folder path by default (GitHub-first) | [v0.10.1.md](./v0.10.1.md) |
| **`v0.10.0`** | 2026-12-28 | feat(qa,security): add zero-dependency OS keychain helper, desktop smoke tests, and sync | [v0.10.0.md](./v0.10.0.md) |
| **`v0.9.0`** | 2026-12-28 | feat(security): enforce 0700/0600 local data permissions and add Open Data Folder / Clea | [v0.9.0.md](./v0.9.0.md) |
| **`v0.8.0`** | 2026-12-28 | feat(composer): add XSS-safe real-time streaming Markdown renderer | [v0.8.0.md](./v0.8.0.md) |
| **`v0.7.0`** | 2026-12-28 | feat(ui): add search box to ModelsPreview in Settings | [v0.7.0.md](./v0.7.0.md) |
| **`v0.6.3`** | 2026-12-28 | fix(ui): prevent Trajectory rows from shrinking vertically inside flex list | [v0.6.3.md](./v0.6.3.md) |
| **`v0.6.1`** | 2026-12-28 | fix(ui): remove duplicate model inputs from SettingsPanel (ModelsPreview handles selecti | [v0.6.1.md](./v0.6.1.md) |
| **`v0.6.0`** | 2026-12-28 | feat(agent): add interactive permissions, live command output streaming, auto-compaction | [v0.6.0.md](./v0.6.0.md) |
| **`v0.5.0`** | 2026-12-28 | feat(composer): add live SSE streaming, thinking blocks, 15 autonomous tools, invalid-JS | [v0.5.0.md](./v0.5.0.md) |
| **`v0.4.2`** | 2026-12-28 | ci: parallelize server tests (unit/integration/e2e) and web test/build into 6 jobs | [v0.4.2.md](./v0.4.2.md) |
| **`v0.4.1`** | 2026-12-28 | fix(ci): prevent gh-login hang in tests and reject non-map workflow YAML | [v0.4.1.md](./v0.4.1.md) |
| **`v0.4.0`** | 2026-12-28 | Multi-tab TUI redesign, SGR mouse controller, full test suites & hardening | [v0.4.0.md](./v0.4.0.md) |
| **`v0.3.0`** | 2026-12-28 | Electron desktop app, unsigned multi-OS packaging, SSE real-time sync & 31 LLM providers | [v0.3.0.md](./v0.3.0.md) |
| **`v0.2.0`** | 2026-12-28 | Composer, two-pane Settings, GitHub PRs/Actions, Overview dashboard & Graph rebuild | [v0.2.0.md](./v0.2.0.md) |
| **`v0.1.0`** | 2026-12-28 | Initial static cross-file scanner, verified patch loop, SHA-256 audit, CLI, swarm & MCP | [v0.1.0.md](./v0.1.0.md) |

> **Note:** No git tags have been pushed yet; these version files group real committed milestones on `main` and are ready to pair with `git tag v0.x.0` at release time.
