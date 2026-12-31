# server/src/browser/

SSRF-safe runtime HTTP/TLS header auditing and headless browser/web actions.

| File | Responsibility |
|---|---|
| `browserScanner.ts` | Level 1 SSRF-safe HTTP/TLS security header auditor + optional Level 2 Playwright Chromium runner (`pageTitle`, `consoleErrors`, `failedRequests`) with bounded response reads |
| `browserActions.ts` | Headless Playwright DOM inspection, text extraction, interactive actions (without wasted base64 PNG encoding for LLM calls), and bounded fetch helpers |

Security note: all outbound URLs pass SSRF validation blocking private/loopback/link-local/metadata IPs.
