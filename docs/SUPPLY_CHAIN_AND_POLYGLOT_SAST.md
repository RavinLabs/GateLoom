# Supply-Chain Behavior & Polyglot SAST

GateLoom extends beyond static config rules and known CVEs with two zero-execution analyzers:

1. **Pre-Advisory Supply-Chain Behavior (`supplyChainBehavior.ts`)** — Socket.dev-style risk checks before a CVE exists.
2. **Polyglot SAST (`polyglotSast.ts`)** — Multi-language static analysis across **TS/JS, Python, Go, Java, Rust, and C/C++**.

---

## 1. Supply-Chain Behavior Rules

| Rule ID | Severity | What It Detects |
| :--- | :---: | :--- |
| **`SC-TYPOSQUAT`** | `high` | Levenshtein edit-distance (`1–2`) matches against popular npm & PyPI packages (e.g., `lodahs` → `lodash`, `reqeusts` → `requests`). |
| **`SC-INSTALL-SCRIPT`** | `critical` / `high` | Suspicious `preinstall` / `install` / `postinstall` / `prepare` hooks invoking `curl`, `wget`, `powershell`, `eval`, `node -e`, `base64`, `/dev/tcp`. |
| **`SC-UNTRUSTED-SOURCE`** | `high` | Plaintext `http://`, `git+http://`, or raw IP dependency URLs in `package.json` / `requirements*.txt`. |
| **`SC-OBFUSCATION`** | `high` | High-entropy base64/hex decoding blobs or `eval(atob(...))` payloads in source files. |
| **`SC-EXFIL-BEHAVIOR`** | `critical` | Credential path reads (`~/.ssh`, `.aws/credentials`) combined with outbound HTTP/socket calls. |

> **Honest scope:** Runs statically without downloading or executing third-party registry tarballs.

---

## 2. Polyglot SAST Coverage

| Language | Engine | Rule Prefixes / Checks |
| :--- | :--- | :--- |
| **TypeScript / JavaScript** | TypeScript Compiler AST (`astSast.ts`) | `AST-SQLI`, `AST-CMDI`, `AST-PATH-TRAVERSAL`, `AST-SSRF`, `AST-EVAL` |
| **Python (`.py`)** | Comment-aware static rules | `POLY-PY-EVAL`, `POLY-PY-DESERIALIZE` (`pickle`/`yaml.load`), `POLY-PY-SHELL`, `POLY-PY-TLS` |
| **Go (`.go`)** | Comment-aware static rules | `POLY-GO-SHELL`, `POLY-GO-TLS`, `POLY-GO-SQLI` |
| **Java (`.java`)** | Comment-aware static rules | `POLY-JAVA-EXEC`, `POLY-JAVA-DESERIALIZE` |
| **Rust (`.rs`)** | Comment-aware static rules | `POLY-RS-TLS`, `POLY-RS-SHELL` |
| **C / C++ (`.c`/`.cpp`/`.h`/`.hpp`)** | Comment-aware static rules | `POLY-C-UNSAFE-FUNC` (`gets`/`strcpy`/`strcat`/`sprintf`), `POLY-C-SYSTEM` |

> **Honest scope:** TS/JS uses real AST intra-procedural taint tracking; Python, Go, Java, Rust, and C/C++ use comment-aware static security rules (not inter-procedural CodeQL).

---

## 3. CLI, Composer (`47` tools) & MCP (`26` tools)

```bash
# CLI
gateloom supply-chain <path|github-url> [--json]
gateloom inspect-tarball <pkg> [version] [--json]   # in-memory registry.npmjs.org tarball scan (zero execution)
gateloom polyglot-sast <path|github-url> [--json]
```

- **Live npm tarball inspector:** [`server/src/scanner/tarballInspector.ts`](../server/src/scanner/tarballInspector.ts) (strict `registry.npmjs.org` allowlist, `3 MB` cap, `120` text entries, zero disk writes/execution).
- **Composer & MCP tools:** `gateloom_supply_chain_behavior`, `gateloom_inspect_tarball`, `gateloom_polyglot_sast`
- **Source & tests:** [`server/src/scanner/supplyChainBehavior.ts`](../server/src/scanner/supplyChainBehavior.ts), [`server/src/scanner/polyglotSast.ts`](../server/src/scanner/polyglotSast.ts), [`server/test/unit/supplyChainBehavior.test.ts`](../server/test/unit/supplyChainBehavior.test.ts), [`server/test/unit/polyglotSast.test.ts`](../server/test/unit/polyglotSast.test.ts)
