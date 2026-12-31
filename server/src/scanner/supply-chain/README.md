# server/src/scanner/supply-chain/

Dependency vulnerability auditing and in-memory package inspection (zero execution, zero disk writes).

| File | Responsibility |
|---|---|
| `osvAudit.ts` | Real OSV.dev batch CVE lookup over lockfiles (`package-lock.json`, etc.) |
| `supplyChainBehavior.ts` | Behavioral risk scoring for install scripts, obfuscation, and suspicious outbound patterns |
| `tarballInspector.ts` | In-memory, read-only npm tarball inspector checking typosquats, lifecycle scripts, and exfiltration patterns |
