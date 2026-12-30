# GateLoom Real-World Benchmarks & QA Audit

> **Environment:** Measured locally on `2026-12-30` · `Node v22.23.1` · `linux/x64` · `Trivy v0.77.0` · loopback `http://127.0.0.1:8787` (excludes internet/TLS RTT) · commit `cf198b1` (`v0.62.0`, `llmMode: live_llm`, `payloadEncryption: true`, `storageBackend: sqlite`).

Every latency, HTTP status, finding count, CVE count, and exit code below was measured **live** against real public repositories, real npm packages, real container images, and real public URLs. Zero numbers are fabricated or estimated. Competitor tables list documented capabilities and pricing only — we do not invent third-party timings.

---

## 1. Executive Summary

| Dimension | Measured Result |
| :--- | :--- |
| **Live Loopback API Median Latency** | **`2.19 ms – 3.55 ms`** (`47` Composer tools, `26` MCP tools, `/api/rules/test`, `401`/`403` gates) |
| **Zero-Clone Full-Tree GitHub Scan** | **`6.24 s – 6.78 s`** (`Corridor-Audit` `57/417` files, `GateLoom` `36/561` files, `500` OSV.dev pkgs each, `auditChainValid: true`) |
| **AST CVE Reachability Noise Reduction** | **`75%` immediate triage reduction** on `Corridor-Audit` (`4` CVEs → **`1` reachable**, `3` direct-unreachable) in **`4.69 s`** |
| **In-Memory npm Tarball Inspection** | **`1.07 s – 1.08 s`** per package (`chalk@6.0.1`, `express@5.3.0`), zero execution, zero disk writes |
| **Container OS/Layer CVE Scan (`Trivy v0.77.0`)** | **`62` real CVEs in `1.07 s`** on cached `node:22-alpine` |
| **Live Runtime Probes (`github.com`, `owasp.org`, `huggingface.co`)** | **`1.68 s – 2.36 s`**, **`0` false-positive exposed paths** |
| **SSRF Attack Matrix** | **`3 / 3` blocked** (`127.0.0.1`, `169.254.169.254`, `file:///etc/passwd`) |
| **New Security Module Unit Tests** | **`20 / 20` passed** (`645.9 ms`) across `8` test suites |

---

## 2. HTTP API & Security Gate Latency (5 Samples Each, Loopback)

| Endpoint | HTTP | Size | Min (ms) | Median (ms) | Max (ms) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| `GET /api/health` | `200` | `473 B` | `2.22` | **`3.35`** | `42.38` |
| `GET /api/composer/tools` (`47` tools) | `200` | `8,980 B` | `2.09` | **`3.05`** | `3.40` |
| `POST /mcp` `tools/list` (`26` tools) | `200` | `8,476 B` | `2.88` | **`3.43`** | `6.66` |
| `POST /api/rules/test` | `200` | `373 B` | `3.04` | **`3.55`** | `4.05` |
| `GET /api/scans` (unauthenticated) | `401` | `57 B` | `2.16` | **`2.19`** | `2.25` |
| `POST /api/scans` (foreign-origin CSRF) | `403` | `100 B` | `2.13` | **`2.27`** | `2.59` |

---

## 3. Real Public GitHub Repository Benchmarks (Zero Clone)

| Repository | Wall Clock | Files Scanned | OSV.dev Audited | Findings | Agents | Audit Chain | Exit |
| :--- | :---: | :---: | :--- | :---: | :---: | :---: | :---: |
| `RavinLabs/Corridor-Audit` | **`6,782.8 ms`** | **`57 / 417`** | `500` pkgs (`4` vulnerable) | **`6`** | `119` | `true` | `0` |
| `RavinLabs/GateLoom` | **`6,236.0 ms`** | **`36 / 561`** | `500 / 918` pkgs (`6` vulnerable) | **`25`** | `77` | `true` | `0` |
| `facebook/react` *(honest note)* | `9,621.6 ms` | — | — | — | — | — | `null` |

> **Honest Note (`facebook/react`):** The benchmark harness used Node `spawnSync` with its default `1 MB` stdout `maxBuffer`, which truncated the `--json` output of the huge monorepo (not a scanner crash). Redirect `--json` to a file for giant monorepos.

---

## 4. Power-User Security Suite Measurements

| Analyzer | Target | Time | Key Measured Output |
| :--- | :--- | :---: | :--- |
| **`reachability`** | `RavinLabs/Corridor-Audit` | **`4,686.7 ms`** | `50` files, `182` imports, `4` CVEs → **`1` reachable (`zod@3.25.76`), `3` direct-unreachable** |
| **`supply-chain`** | GateLoom `server/` (local) | **`669.4 ms`** | `1` manifest, `9` pkgs, `118` source files, **`0` findings** |
| **`supply-chain`** | `RavinLabs/Corridor-Audit` | **`2,043.5 ms`** | `1` manifest, `27` pkgs, `49` source files, **`1` install-script finding** |
| **`polyglot-sast`** | GateLoom `server/src` | **`960.2 ms`** | `103` TS/JS files, `1` finding (`AST-PATH-TRAVERSAL` at `cli/index.ts:151`) |
| **`polyglot-sast`** | `RavinLabs/Corridor-Audit` | **`2,201.7 ms`** | `50` TS/JS files, **`0` findings** |
| **`ci-harden`** | GateLoom repo (local) | **`656.8 ms`** | `3` workflows, `7` findings, **`3` verified YAML auto-patches** |
| **`ci-harden`** | `RavinLabs/GateLoom` (remote) | **`2,003.2 ms`** | `3` workflows, `7` findings, **`3` verified YAML auto-patches** |
| **`inspect-tarball`** | `chalk@6.0.1` | **`1,077.6 ms`** | `16,463 B`, `11` text entries, **`0` findings** (zero execution) |
| **`inspect-tarball`** | `express@5.3.0` | **`1,074.6 ms`** | `22,968 B`, `9` text entries, **`0` findings** (zero execution) |
| **`image-scan` (`trivy`)** | `node:22-alpine` | **`1,072.5 ms`** | **`62` real CVEs** (cached layer scan) |
| **`image-scan` (`trivy`)** | `nginx:latest` *(honest note)* | `120,064.3 ms` | Hit `120 s` pull timeout on uncached Debian layers |

---

## 5. Live Runtime Surface Probes & SSRF Blocks

| Target URL | Time | Grade | Score | Exposed Paths | Findings | SSRF Blocked? |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| `https://github.com` | **`2,355.2 ms`** | **`A`** | `94` | **`0`** | `1` | — |
| `https://owasp.org` | **`1,877.0 ms`** | **`A`** | `94` | **`0`** | `1` | — |
| `https://huggingface.co` | **`1,678.5 ms`** | **`B`** | `88` | **`0`** | `2` | — |
| `http://127.0.0.1:8787` | `635.5 ms` | — | — | — | — | **BLOCKED (`EXIT=1`)** |
| `http://169.254.169.254/` | `633.4 ms` | — | — | — | — | **BLOCKED (`EXIT=1`)** |
| `file:///etc/passwd` | `613.8 ms` | — | — | — | — | **BLOCKED (`EXIT=1`)** |

---

## 6. Unit Test Verification (`8` Security Modules)

```text
tests 20 · pass 20 · fail 0 · duration_ms 645.87
  prGate.test.js              5/5
  reachability.test.js        4/4
  customRules.test.js         3/3
  runtimeCspm.test.js         3/3
  supplyChainBehavior.test.js 2/2
  polyglotSast.test.js        1/1
  ciHardening.test.js         1/1
  tarballInspector.test.js    1/1
```
