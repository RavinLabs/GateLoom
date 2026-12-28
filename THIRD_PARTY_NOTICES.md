# Third-Party Notices

Generated automatically by [`scripts/generate-third-party-notices.mjs`](./scripts/generate-third-party-notices.mjs) directly from installed `package.json` metadata and lockfiles across `server/`, `web/`, and `desktop/`.

> Every version, license identifier, author, and source URL below is read directly from installed package metadata on disk. Nothing is fabricated or manually guessed.

- **Generated:** 2026-12-28
- **Direct packages documented:** **24** (9 `server/` + 13 `web/` + 2 `desktop/`)
- **Locked dependency tree entries:** 88 (`server/`) · 278 (`web/`) · 320 (`desktop/`)
- **Regenerate:** `node scripts/generate-third-party-notices.mjs`

---

## License Summary (Direct Packages)

| SPDX License | Direct Package Count |
| :--- | :---: |
| `MIT` | 19 |
| `Apache-2.0` | 2 |
| `ISC` | 2 |
| `BSD-3-Clause` | 1 |

---

## Backend & CLI/TUI Dependencies (`server/`)

| Package | Version | Scope | License | Author / Maintainer | Source |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `@types/cors` | `2.8.19` | dev | `MIT` | — | [link](https://github.com/DefinitelyTyped/DefinitelyTyped) |
| `@types/diff` | `7.0.2` | dev | `MIT` | — | [link](https://github.com/DefinitelyTyped/DefinitelyTyped) |
| `@types/express` | `4.17.25` | dev | `MIT` | — | [link](https://github.com/DefinitelyTyped/DefinitelyTyped) |
| `@types/node` | `22.20.8` | dev | `MIT` | — | [link](https://github.com/DefinitelyTyped/DefinitelyTyped) |
| `cors` | `2.8.6` | runtime | `MIT` | Troy Goode | [link](https://github.com/expressjs/cors) |
| `diff` | `7.0.0` | runtime | `BSD-3-Clause` | — | [link](https://github.com/kpdecker/jsdiff) |
| `express` | `4.22.3` | runtime | `MIT` | TJ Holowaychuk | [link](https://github.com/expressjs/express) |
| `typescript` | `5.9.3` | dev | `Apache-2.0` | Microsoft Corp. | [link](https://github.com/microsoft/TypeScript) |
| `yaml` | `2.9.1` | runtime | `ISC` | Eemeli Aro | [link](https://github.com/eemeli/yaml) |

---

## Frontend Web Dependencies (`web/`)

| Package | Version | Scope | License | Author / Maintainer | Source |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `@testing-library/react` | `16.3.3` | dev | `MIT` | Kent C. Dodds | [link](https://github.com/testing-library/react-testing-library) |
| `@types/react` | `18.3.33` | dev | `MIT` | — | [link](https://github.com/DefinitelyTyped/DefinitelyTyped) |
| `@types/react-dom` | `18.3.7` | dev | `MIT` | — | [link](https://github.com/DefinitelyTyped/DefinitelyTyped) |
| `@vitejs/plugin-react` | `4.7.0` | dev | `MIT` | Evan You | [link](https://github.com/vitejs/vite-plugin-react) |
| `@vitest/coverage-v8` | `3.2.7` | dev | `MIT` | Anthony Fu | [link](https://github.com/vitest-dev/vitest) |
| `@xyflow/react` | `12.12.1` | runtime | `MIT` | — | [link](https://github.com/xyflow/xyflow) |
| `jsdom` | `31.3.0` | dev | `MIT` | — | [link](https://github.com/jsdom/jsdom) |
| `lucide-react` | `0.475.0` | runtime | `ISC` | Eric Fennis | [link](https://github.com/lucide-icons/lucide) |
| `react` | `18.3.1` | runtime | `MIT` | — | [link](https://github.com/facebook/react) |
| `react-dom` | `18.3.1` | runtime | `MIT` | — | [link](https://github.com/facebook/react) |
| `typescript` | `5.9.3` | dev | `Apache-2.0` | Microsoft Corp. | [link](https://github.com/microsoft/TypeScript) |
| `vite` | `6.4.6` | dev | `MIT` | Evan You | [link](https://github.com/vitejs/vite) |
| `vitest` | `3.2.7` | dev | `MIT` | Anthony Fu | [link](https://github.com/vitest-dev/vitest) |

---

## Desktop Runtime & Packaging (`desktop/`)

| Package | Version | Scope | License | Author / Maintainer | Source |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `electron` | `35.7.5` | dev | `MIT` | Electron Community | [link](https://github.com/electron/electron) |
| `electron-builder` | `26.18.0` | dev | `MIT` | Vladimir Krivosheev | [link](https://github.com/electron-userland/electron-builder) |

---

## External APIs & Optional System Tools

| Component / Service | Purpose | Required? |
| :--- | :--- | :---: |
| **Node.js** | Runtime for backend server, CLI, TUI, and MCP stdio server | Yes (or bundled inside Electron) |
| **GitHub CLI (`gh`)** | Native system authentication, repository listing, and PR/Actions access without manual tokens | No (optional) |
| **GitHub REST & GraphQL APIs** (`api.github.com`, `raw.githubusercontent.com`) | Static config retrieval, contribution activity heatmap, PRs, and GitHub Actions control | Only for GitHub features |
| **OpenAI-compatible LLM APIs** (31 optional providers in catalog, user-supplied key) | Optional advisory cross-file reasoning; GateLoom runs in `deterministic_fallback` with no key | No (optional) |
| **Model Context Protocol (MCP)** | JSON-RPC stdio and Streamable HTTP (`/mcp`) integration interface | No (optional) |

---

## Prior-Art References (Not Bundled Code)

GateLoom does **not** include, fork, or vendor code from the tools below; they are acknowledged solely for honest technical comparison:

- [Zizmor](https://zizmor.sh/) — Rust GitHub Actions security scanner
- [StepSecurity](https://www.stepsecurity.io/) — GitHub Actions hardening & SHA pinning platform
- [GitHub Code Scanning Autofix](https://docs.github.com/en/code-security/concepts/code-scanning/autofix-for-code-scanning) — Automated security fix suggestions

---

## Original Assets

- `assets/logo.svg`, `assets/banner.svg`, `assets/architecture-3d.svg`, and `web/public/logo.svg` are original vector SVGs created for GateLoom.
- `desktop/assets/icon.png` and `desktop/assets/icon.ico` are rasterized from `assets/logo.svg`.

---

## Project License

GateLoom itself is licensed under the [MIT License](./LICENSE). All third-party packages listed above remain subject to their respective upstream licenses.
