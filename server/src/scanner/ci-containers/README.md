# server/src/scanner/ci-containers/

Deterministic scanners for CI/CD workflows, container builds, and orchestration manifests.

| File | Responsibility |
|---|---|
| `workflow.ts` | GitHub Actions YAML AST scanner (permissions, unpinned actions, `pull_request_target`, script injection) |
| `dockerfile.ts` | Dockerfile scanner (root user, unpinned base images, leaked secrets, risky `curl \| sh` layers) |
| `compose.ts` | Docker Compose scanner (privileged containers, host mounts, exposed sensitive ports, secrets) |
| `ciHardening.ts` | Cross-CI hardening evaluator and remediation advisor |
| `containerImageScan.ts` | Container image reference and metadata vulnerability/configuration checks |
