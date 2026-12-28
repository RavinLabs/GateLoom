# fixtures/

Shared test inputs for the server suites. Fictional but realistic configs — these exist only
so deterministic behavior (rule IDs, patches, chains) can be asserted exactly. They are never
shown in the product UI.

| File | Contents |
|---|---|
| `configs.ts` | Insecure/secure workflow, Dockerfile and compose samples (per-rule triggers, cross-file secret-leak pair, benign localhost dev override) as strings + `fileInput` helper |
| `runs.ts` | `fakeFile` / `fakeFinding` / `fakeRun` factories for render/correlator/store unit tests (only fields under test are populated) |

Rules: add new samples here instead of inlining long YAMLNow in tests; keep samples minimal
(one misconfiguration family per fixture where practical) and label insecure vs secure in the name.
