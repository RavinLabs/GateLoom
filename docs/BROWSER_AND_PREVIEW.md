# GateLoom Secure Browser & Universal File Preview

This document covers the two Right-Sidebar inspection surfaces: **Browser** (live URL security auditing & viewing) and **Universal Preview** (multi-format file rendering for both local and GitHub App repositories).

---

## 1. GateLoom Secure Browser (`RsBrowserTab.tsx`)

### Two Security Levels
| Level | Runtime | How It Works |
|---|---|---|
| **Level 1 (Default on Web SaaS / VPS)** | Node `fetch` (`server/src/browserScanner.ts`) | Fast (~200 ms), zero extra RAM, SSRF-protected HTTP/TLS security header audit returning an `A–F` grade (`0–100`) and remediation per check. |
| **Level 2 (Electron Desktop / Optional VPS Flag)** | Electron Chromium (built-in) or `GATELOOM_ENABLE_BROWSER=1` | Shows full live view inside the Right Sidebar and exposes a Super Admin runtime toggle (`POST /api/admin/browser-mode`) inside **AdminPanel**. |

> Note: When Level 2 is enabled and the optional `playwright` Chromium runtime is installed on the host, `POST /api/browser/scan` launches an ephemeral headless context (`15s` timeout) to capture `pageTitle`, `consoleErrors`, `failedRequests`, and `screenshotDataUrl`. Otherwise, it transparently falls back to Level 1 with `engine: 'headers'`, `level2Attempted: true`, and an honest `level2Note`.

### API Endpoints (`server/src/routes/browser.ts`)
- `GET /api/browser/status` → `{ level1: true, level2Enabled: boolean, mode: 'headers' | 'playwright' }`
- `POST /api/browser/scan` → accepts `{ url }`, runs Level 1 SSRF-protected header audit, returns `{ url, finalUrl, statusCode, durationMs, grade, score, https, checks[], headers, cookies, scannedAt }`
- `POST /api/admin/browser-mode` → `super_admin` only; toggles Level 2 runtime override and records an `audit_events` entry

### Security Controls
- **Strict SSRF Guard** (`validatePublicHttpUrl` & `isPrivateOrBlockedHost`):
  - Blocks `localhost`, `*.localhost`, `*.local`, `*.internal`
  - Blocks IPv4 loopback/private/link-local (`127.0.0.0/8`, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `169.254.0.0/16`, `100.64.0.0/10`, `0.0.0.0/8`)
  - Blocks IPv6 loopback/ULA/link-local (`::1`, `::`, `fc00::/7`, `fd00::/8`, `fe80::/10`)
  - Rejects non-`http:` / `https:` schemes (e.g. `file:///etc/passwd`, `javascript:`) **before** any prefix normalization
  - Re-validates the final host after HTTP redirects
- **Sandboxed Live Frame:** `<iframe sandbox="allow-scripts allow-forms allow-same-origin" referrerPolicy="no-referrer" />`
- **Per-User History Isolation:** saved history is keyed in `localStorage` as `gateloom-browser-history:<userId>`.

### Toolbar & Menu Controls
- **`←` Back** / **`→` Forward** (navigation stack)
- **`↻` Reload** / **Hard reload** (clears report + refreshes frame key)
- **`⌂` Home** (quick bookmarks + isolated recent history)
- **Omnibox** (`Search or enter address`) with HTTPS lock indicator
- **Shield Toggle** (switches between **Security Header Audit** and **Live View**)
- **`⋯` Menu:** `Zoom` (`50%–200%`), `Copy link`, `Hard reload`, `Open in default browser`, `Security Header Audit`, `Clear history`

### Checks Performed (Level 1)
1. **HTTPS / TLS**
2. **Strict-Transport-Security (HSTS)**
3. **Content-Security-Policy (CSP)**
4. **Clickjacking Protection (`X-Frame-Options` / CSP `frame-ancestors`)**
5. **MIME Sniffing Protection (`X-Content-Type-Options: nosniff`)**
6. **Referrer-Policy**
7. **CORS Policy** (flags wildcard `*`, fails on `*` + credentials)
8. **Cookie Security Flags** (`HttpOnly`, `Secure`)

---

## 2. Universal Right-Sidebar Preview (`RsPreviewTab.tsx`)

Clicking any file in **Files**, **Findings**, **Verified Patch Diff**, or **Blast-Radius Graph** automatically opens a Preview tab labeled with that file's real name (no empty static Preview tile on the Start page).

### Backend Binary-Safe File API (`server/src/fileMime.ts`)
- Both `/api/github-app/file` and `/api/workspace/file` return:
  `{ path, content, encoding: 'utf8' | 'base64', mimeType, size, binary }`
- Caps: **`500 KB`** for text files (`HTTP 413` above limit), **`8 MB`** for binary preview files.
- Secret files (`.env`, `*.pem`, `*.key`, `*.p12`, `*.pfx`, `id_rsa`, `id_ed25519`) are always blocked (`HTTP 403`).

### Supported Formats (Lazy-Loaded Chunks)
| Format | Component | Features |
|---|---|---|
| Markdown (`.md`, `.mdx`, `.markdown`) | `preview/MarkdownMermaidView.tsx` | GFM tables, `DOMPurify` XSS sanitization, `Rendered / Raw` toggle, live **Mermaid SVG diagram rendering** |
| Mermaid (`.mmd`, `.mermaid`) | `preview/MarkdownMermaidView.tsx` | Standalone dark-mode SVG rendering + `Rendered / Raw` toggle |
| Images (`.png`, `.jpg`, `.jpeg`, `.gif`, `.webp`, `.bmp`, `.ico`, `.avif`) | `preview/MediaPreview.tsx` | Stable `data:` URIs (zero `blob:` revocation races), zoom (`25%–400%`), `Fit`, checkerboard toggle, `onError` fallback |
| SVG (`.svg`) | `preview/MediaPreview.tsx` | Stable UTF-8 `data:` URI rendering, `minWidth: 96`, `Rendered / Raw` toggle |
| PDF (`.pdf`) | `preview/MediaPreview.tsx` | Native Chromium/Electron PDF viewer via Blob URL `<iframe>`, `Open tab`, download |
| Excel / Spreadsheets (`.xlsx`, `.xls`, `.ods`, `.csv`, `.tsv`) | `preview/SpreadsheetView.tsx` | Multi-sheet tabs, sticky headers, row numbers (up to 500 displayed rows per sheet; `Raw` toggle for CSV/TSV) |
| Word (`.docx`) | `preview/DocxView.tsx` | Client-side `mammoth` → `DOMPurify` sanitized dark-mode HTML |
| PowerPoint (`.pptx`) | `preview/PptxView.tsx` | Parses `ppt/slides/slide*.xml` via `jszip` with `Prev / Next` controls and speaker notes |
| JSON (`.json`) | `RsPreviewTab.tsx` | Pretty-print `Rendered / Raw` toggle, wrap, copy, download |
| Code & Text | `RsPreviewTab.tsx` | Line numbers, finding-line highlights, wrap, copy, download, `Open on GitHub` |
| Other Binaries | `RsPreviewTab.tsx` | Format badge, size, one-click Download |
