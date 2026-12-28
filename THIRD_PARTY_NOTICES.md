# Third-Party Notices

Generated automatically by [`scripts/generate-third-party-notices.mjs`](./scripts/generate-third-party-notices.mjs) from actual installed `package.json` metadata in `server/node_modules` and `web/node_modules`.

- **Generated:** 2026-12-28
- **Direct packages documented:** 9 (`server/`) + 9 (`web/`)
- **Regenerate:** `node scripts/generate-third-party-notices.mjs`

---

## Backend Dependencies (`server/`)

| Package | Version | Scope | License | Source |
| :--- | :--- | :---: | :--- | :--- |
| `@types/cors` | `2.8.19` | dev | MIT | [link](https://github.com/DefinitelyTyped/DefinitelyTyped) |
| `@types/diff` | `7.0.2` | dev | MIT | [link](https://github.com/DefinitelyTyped/DefinitelyTyped) |
| `@types/express` | `4.17.25` | dev | MIT | [link](https://github.com/DefinitelyTyped/DefinitelyTyped) |
| `@types/node` | `22.20.8` | dev | MIT | [link](https://github.com/DefinitelyTyped/DefinitelyTyped) |
| `cors` | `2.8.6` | runtime | MIT | [link](https://github.com/expressjs/cors) |
| `diff` | `7.0.0` | runtime | BSD-3-Clause | [link](https://github.com/kpdecker/jsdiff) |
| `express` | `4.22.3` | runtime | MIT | [link](https://github.com/expressjs/express) |
| `typescript` | `5.9.3` | dev | Apache-2.0 | [link](https://github.com/microsoft/TypeScript) |
| `yaml` | `2.9.1` | runtime | ISC | [link](https://github.com/eemeli/yaml) |

---

## Frontend Dependencies (`web/`)

| Package | Version | Scope | License | Source |
| :--- | :--- | :---: | :--- | :--- |
| `@types/react` | `18.3.33` | dev | MIT | [link](https://github.com/DefinitelyTyped/DefinitelyTyped) |
| `@types/react-dom` | `18.3.7` | dev | MIT | [link](https://github.com/DefinitelyTyped/DefinitelyTyped) |
| `@vitejs/plugin-react` | `4.7.0` | dev | MIT | [link](https://github.com/vitejs/vite-plugin-react) |
| `@xyflow/react` | `12.12.1` | runtime | MIT | [link](https://github.com/xyflow/xyflow) |
| `lucide-react` | `0.475.0` | runtime | ISC | [link](https://github.com/lucide-icons/lucide) |
| `react` | `18.3.1` | runtime | MIT | [link](https://github.com/facebook/react) |
| `react-dom` | `18.3.1` | runtime | MIT | [link](https://github.com/facebook/react) |
| `typescript` | `5.9.3` | dev | Apache-2.0 | [link](https://github.com/microsoft/TypeScript) |
| `vite` | `6.4.6` | dev | MIT | [link](https://github.com/vitejs/vite) |

---

## Optional External Services

| Service | Usage | Required? |
| :--- | :--- | :---: |
| **GitHub Public REST API** (`api.github.com`, `raw.githubusercontent.com`) | Static config file retrieval for public `https://github.com/<owner>/<repo>` URLs | Only for repo scans |
| **OpenAI-compatible LLM API** (configured via `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL`) | Advisory-only cross-file risk notes (falls back cleanly to `deterministic_fallback`) | No |

---

## Prior-Art References (Not Bundled Code)

Gateloom does **not** include or vendor code from the tools below; they are referenced solely for honest comparison:

- [Zizmor](https://zizmor.sh/) — Rust GitHub Actions security scanner
- [StepSecurity](https://www.stepsecurity.io/) — GitHub Actions hardening & pinning platform
- [GitHub Code Scanning Autofix](https://docs.github.com/en/code-security/concepts/code-scanning/autofix-for-code-scanning) — Automated security fix suggestions

---

## Original Assets

- `assets/logo.svg`, `assets/banner.svg`, `assets/architecture-3d.svg`, and `web/public/logo.svg` are original vector SVGs created specifically for Gateloom.
