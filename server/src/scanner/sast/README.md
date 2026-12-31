# server/src/scanner/sast/

Source-code static analysis (SAST), framework security rules, custom rule evaluation, and vulnerability reachability.

| File | Responsibility |
|---|---|
| `appSecurityCode.ts` | Security checks on auth, middleware, crypto, and webhook handler code |
| `astSast.ts` | AST-based static analysis for JavaScript / TypeScript |
| `polyglotSast.ts` | Multi-language static security checks across common backend languages |
| `customRules.ts` | Safe user-defined custom rule loader and evaluator |
| `reachability.ts` | Import/call-graph reachability check estimating whether vulnerable packages are actually imported |
