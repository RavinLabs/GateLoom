# GateLoom Demo Video & Release Plan (`v0.75.0`)

Saved plan for recording the next landing-page walkthrough video and wrapping up optional post-launch items.

---

## 1. Verified Live Parallel-Subagent Smoke Test (`2026-12-30`)

Executed live via `runComposerAgentLoop()` (`nvidia/nemotron-3.5-super-vl-120b-a12b`, zero errors, zero timeouts, zero blank output) against the real zero-clone scan of `RavinLabs/GateLoom` (`36` files, `25` findings):

- **Main agent ID:** `agent-main-7hot3b` (`depth=0`)
- **Child subagents spawned simultaneously at `7.3s`:**
  - `agent-main-7hot3b:sub-1` (`CI/CD Auditor`, `parent=agent-main-7hot3b`) — `3` tools (`gateloom_list_scans`, `gateloom_get_scan`, `gateloom_explain`), `20.6s`, `ok=true`
  - `agent-main-7hot3b:sub-2` (`Supply-Chain Scout`, `parent=agent-main-7hot3b`) — `1` tool (`gateloom_inspect_tarball` on `chalk@5.3.0`), `11.8s`, `ok=true`
  - `agent-main-7hot3b:sub-3` (`Runtime Prober`, `parent=agent-main-7hot3b`) — `2` tools (`gateloom_runtime_probe`, `gateloom_browser_scan_url` on `https://owasp.org`), `25.0s`, `ok=true`
- **True parallel speedup:** **`25.0s`** wall time for all 3 subagents combined (vs. `57.4s` sequential — **`2.3×` faster**)
- **Rolled-up token usage:** `95,060` total tokens (`89,245` prompt · `5,815` completion · `2,251` reasoning) across `11` steps
- **Final synthesized output:** `4,129` chars of rendered OpenUI Lang (`HeroBanner`, 4-card `KpiCard` grid: `14` CI/CD findings · `0` supply-chain risks on `chalk@5.3.0` · `1` missing header `Permissions-Policy` · Grade `A` `94/100` on `owasp.org`)
- **Total end-to-end runtime:** `55.5s`

---

## 2. Next Demo Video Plan (Record Later)

- **Format:** `1600×900` VP9 `.webm` (~`4 MB`), zero overlay covering app chrome, cache-busted URL (`?v=6`)
- **Chapters to record:**
  1. **Overview** — Real zero-clone scan of `RavinLabs/GateLoom` (`36` files, `25` findings, valid SHA-256 chain)
  2. **Composer · Full Access & 48 Tools** — Unclipped `Callable Agent Tools` popover (`48 total`) + `Full access` toggle
  3. **Live Parallel Subagents (3×)** — Prompt invoking `gateloom_spawn_subagents`:
     - Show all 3 collapsible inline subagent banners streaming simultaneously (`CI/CD Auditor`, `Supply-Chain Scout`, `Runtime Prober`)
     - Show compact animated collapsed `Thinking` banner (single-line rolling preview, shimmer while active)
     - Expand 1 subagent banner to reveal its task, full reasoning trace, tool tiles, and **Report to main agent**
     - Show final unified OpenUI Lang dashboard
  4. **Trajectory & Trace** — Open `BottomDock` → `Trajectory` and `Trace` showing `agentId` / `parentAgentId` parent → child tree (persisted in SQLite `composer_sessions`)
- **Optional:** record user voiceover (`demo.mp4` + mute/unmute controls already built into `InteractiveProductDemo.tsx`)

---

## 3. Optional Post-Launch Items (External / Release Only)

- [ ] **External uptime monitor:** UptimeRobot / Better Stack pinging `https://gateloom.averqel.com/api/health` every 5 min (expect `200` + `"ok":true`)
- [ ] **Off-VPS SQLite backup copy:** Install `rclone` and copy `/opt/gateloom/backups/` (already generated daily at `03:15 UTC`, 14-day retention) to S3 / Cloudflare R2
- [ ] **Rebuild Desktop installers (`.exe` / `.deb` / `.dmg`):** Include Electron OS Keychain (`safeStorage`) persistence from `v0.66.0+` in downloaded binaries
