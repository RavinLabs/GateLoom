# graph/

Cross-file correlation and the blast-radius graph model sent to the frontend.

| File | Responsibility |
|---|---|
| `chains.ts` | `buildCrossFileChains`: CF-001 secret build-arg → Dockerfile ARG/ENV join (strongest, name-based), CF-002 privileged CI + root image, CF-003 script injection + container build |
| `graph.ts` | `buildBlastRadiusGraph`: typed nodes (file/finding/chain) + directed edges from findings and chains |
| `index.ts` | Barrel export |

Chain status derives from finding statuses (`fixed_verified` → `mitigated_verified`/`partial`).
A chain may only claim a join when there is identifier/path evidence between files — co-presence
alone is labelled honestly in its explanation.
