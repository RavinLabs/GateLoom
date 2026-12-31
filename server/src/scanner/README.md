# server/src/scanner/

Deterministic security rule scanners, AST/SAST analyzers, supply-chain auditors, and SARIF exporters. No LLM ever suppresses or invents findings.

| File / folder | Responsibility |
|---|---|
| `index.ts` | Unified scanner entry point dispatching files to the matching deterministic analyzer |
| `shared.ts` | Shared rule helpers, finding constructors, and line-number utilities |
| `categories.ts` | Classifier mapping repository paths to the 8 universal GateLoom configuration categories |
| `universal.ts` | Multi-category deterministic scanner covering Kubernetes, IaC, serverless, governance, secrets, and multi-CI |
| `ci-containers/` | CI/CD workflow, Dockerfile, Docker Compose, CI hardening, and container image scanners (see `ci-containers/README.md`) |
| `sast/` | Source-code AST/polyglot SAST, app security checks, custom YAML rules, and reachability analysis (see `sast/README.md`) |
| `supply-chain/` | OSV.dev CVE auditing, suspicious package behavior analysis, and in-memory npm tarball inspection (see `supply-chain/README.md`) |
| `posture/` | Repository governance posture, runtime CSPM checks, and SARIF 2.1.0 export (see `posture/README.md`) |
