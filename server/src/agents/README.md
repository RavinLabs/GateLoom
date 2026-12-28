# agents/

Multi-agent runtime: one supervisor spawns subagents that run in parallel with failure isolation.

| File | Responsibility |
|---|---|
| `runner.ts` | `AgentRunner`: spawns child agents (parent-linked `AgentRecord`s), emits `agent/spawned/completed/failed` audit events, isolates failures to the supervisor |
| `concurrency.ts` | `mapWithConcurrency`: bounded-parallel map preserving input order |
| `index.ts` | Barrel exports |

Swarm topology (per scan): supervisor root → per-file scanner subagents (parallel, limit 3) →
correlator → per-file patcher subagents (parallel, limit 3; each runs the frozen-context
2-attempt verify loop) → correlator (post-patch) → advisor → graph builder.
Every agent appears in `ScanRun.agents` and in the dashboard swarm panel; a failed subagent
is recorded and the run continues with partial results instead of aborting.
