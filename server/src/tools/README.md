# tools/

Typed tool registry: every pipeline stage is a tool with one execute contract
(`scan-files`, `correlate`, `patch-and-verify`, `advise`, `build-graph`).
The pipeline (`../pipeline.ts`) calls tools by name and emits typed trace events
(`step/start`, `step/end`, `step/error`) into the audit log around each execution.

| File | Responsibility |
|---|---|
| `registry.ts` | `ToolRegistry`: register/get/has/names; duplicate or unknown tools fail loud |
| `index.ts` | `buildDefaultToolRegistry(providerConfig)`: wires scanner/correlator/patcher/advisor/graph functions as tools |

New pipeline stages register here instead of being hardcoded into the pipeline.
