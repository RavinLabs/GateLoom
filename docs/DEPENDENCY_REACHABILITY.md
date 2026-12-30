# Dependency Reachability Analysis (AST-Based)

GateLoom traces whether **`OSV-CVE`** vulnerable packages are **actually imported and called** in your source code — cutting alert fatigue while never silently hiding transitive or unverified risks.

---

## How It Works

```mermaid
flowchart LR
  LOCK["6 Lockfiles<br/>(OSV.dev Batch Audit)"] --> CVES["OSV-CVE Findings<br/>(package · version · ecosystem)"]
  SRC["Source Files<br/>(JS/TS AST · Python · Go)"] --> GRAPH["Import & Call-Site Graph<br/>(ES import · require · dynamic import · subpaths)"]
  CVES --> CLASS["Reachability Classifier"]
  GRAPH --> CLASS
  CLASS --> R1["REACHABLE<br/>(imported + called in source)"]
  CLASS --> R2["IMPORTED<br/>(imported; call site unverified)"]
  CLASS --> R3["UNREACHABLE<br/>(no direct import in scanned files)"]
  CLASS --> R4["UNKNOWN<br/>(0 source files analyzed)"]
```

---

## Status Definitions (Zero Silent Suppression)

| Status | Meaning | Action |
| :--- | :--- | :--- |
| **`reachable`** | Package is **directly imported AND referenced at a call site** (`file:line`). | **Fix first** (highest priority). |
| **`imported`** | Package is imported in source, but a direct call site wasn't confirmed statically (e.g., type-only or re-export). | Review usage & upgrade. |
| **`unreachable`** | No direct import found in analyzed source files (may still be used **transitively** at runtime). | Lower priority; schedule upgrade. |
| **`unknown`** | No JS/TS/Python/Go source files were available to analyze. | Run with source access before deprioritizing. |

---

## Usage Across All Surfaces

### CLI
```bash
gateloom reachability https://github.com/owner/repo
gateloom reachability . --json
```
Exit code: `1` if any CVE is confirmed **`reachable`**, `0` otherwise.

### Composer (`42` tools) & MCP (`21` tools)
- Tool: **`gateloom_reachability_audit`**
- Parameters: `{ repoUrl?: string, path?: string, githubToken?: string }`

---

## Source & Tests
- Engine: [`server/src/scanner/reachability.ts`](../server/src/scanner/reachability.ts)
- Unit tests: [`server/test/unit/reachability.test.ts`](../server/test/unit/reachability.test.ts)
