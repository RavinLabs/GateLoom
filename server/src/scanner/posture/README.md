# server/src/scanner/posture/

Repository governance posture, cloud/runtime checks, and standards-compliant SARIF output.

| File | Responsibility |
|---|---|
| `repoPosture.ts` | Checks branch protection, `CODEOWNERS`, `SECURITY.md`, and repository governance signals |
| `runtimeCspm.ts` | Runtime cloud/CSPM configuration posture checks |
| `sarif.ts` | Converts GateLoom scan runs into SARIF 2.1.0 JSON for GitHub Code Scanning and external tooling |
