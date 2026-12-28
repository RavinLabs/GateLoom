# Gateloom — Idea, Problem & Scope

## 1. The Real Problem

Every day, developers, students, startups, and DevOps teams accidentally commit dangerous misconfigurations inside the files that build and deploy their software:

- **`Dockerfile`:** Running as `root`, unpinned `:latest` base images, `ADD` from untrusted URLs, secrets baked into `ENV`/`ARG`, missing `HEALTHCHECK`, overly broad `chmod 777`.
- **`docker-compose.yml`:** `privileged: true`, mounting `/var/run/docker.sock`, binding databases to `0.0.0.0`, hardcoded passwords/tokens, missing `read_only` / `restart` / `no-new-privileges`.
- **`.github/workflows/*.yml`:** Missing explicit `permissions` or `write-all`, unpinned third-party actions (`@main` / `@v4` instead of commit SHA), dangerous `pull_request_target` with checkout, secret interpolation in `run:` scripts (`${{ github.event... }}` script injection risk), overly broad triggers.

### Honest Comparison With Existing Tools
Single-file scanners and autofixers already exist and are strong:
- **[Zizmor](https://zizmor.sh/)** is a dedicated Rust GitHub Actions security scanner covering template injection, unpinned actions, excessive permissions, and more.
- **[StepSecurity](https://www.stepsecurity.io/)** and **[GitHub Code Scanning Autofix](https://docs.github.com/en/code-security/concepts/code-scanning/autofix-for-code-scanning)** already automate pinning actions, tightening permissions, and suggesting fixes.

**Gateloom's narrower, defensible differentiation** is **not** replacing those tools on single-file linting — it is:
1. **Cross-file correlation** between **`.github/workflows/*.yml` and `Dockerfile`** (and optional `docker-compose*.yml`) in one joined graph — showing how separate findings chain together (for example, a workflow with broad permissions or `pull_request_target` passing a secret/token via `build-args` into a `Dockerfile` `ARG`/`ENV` in a `root` container).
2. **One zero-setup loop:** ingest → cross-file graph → deterministic findings + context exceptions → advisory explanation & patch proposal → deterministic re-verify → reviewable unified `git diff` + SHA-256 audit receipt.

---

## 2. Why We Dropped Ripple AI

During planning (Dec 28), we critically reviewed **Ripple AI** (cross-system work-shift ↔ university-lab swapping) and decided to replace it with **Gateloom**:

- Single-system swaps already exist (**Microsoft Teams Shifts**, **Deputy**, **Section Swap**, **UTS MyTimetable**).
- Connecting *both* a private employer and a university requires institutional API access, GDPR/legal agreements, and massive adoption friction.
- **Gateloom** has **zero adoption gatekeepers**: any single developer or judge opens the live URL, pastes any real public GitHub repo (or YAML/Dockerfile), and gets real verified value in seconds.

---

## 3. Who Uses Gateloom (Real Users Today)

- **Individual Developers & Students (B2C / OSS):** Check a repo before pushing or deploying so you don't leak tokens or expose containers.
- **Startups & Engineering Teams (B2B):** Audit CI/CD pipelines and Docker setups continuously and download clean, verified `git diff` patches ready for pull requests.
- **Hackathon Judges (Demo UX):** Click one of 3 pre-loaded real-world buggy configs **or** paste any public GitHub repo URL right now with zero signup.

---

## 4. What Makes Gateloom Stand Out

1. **Cross-File Risk Correlation (the v0.1 Wedge):** Links workflow triggers, permissions, and `build-args`/secrets directly to the `Dockerfile` instructions that consume them — surfacing compound risks that read less severely as isolated file warnings.
2. **Deterministic Context Rules (No LLM Overrule):** Suppressing/downgrading a rule hit (e.g., `127.0.0.1`-only localhost binding in a dev override file) is performed by **deterministic context rules**, never by an LLM silently overriding security findings. The LLM only explains, prioritizes, and proposes.
3. **Honest Patch Boundaries & Re-Verification:** Re-verification proves *syntax valid + targeted rule cleared + no new configured rule triggered* — **not** that the app still runs or the whole system is secure. Fixes needing external digests/SHAs that aren't fetched from a verified source are honestly flagged **`manual_review`** rather than fabricated.
4. **Tamper-Evident Audit Bundle:** Every pipeline step, rule hit, context exception, patch attempt, and verification result is chained with **SHA-256 hashes** and downloadable as JSON + unified `git diff`.

---

## 5. Honest Limitations (v0.1 Scope)

- **Static Config Analysis Only:** Gateloom inspects `Dockerfile`, `docker-compose*.yml`, and `.github/workflows/*.yml`. It does **not** execute untrusted repository code or scan private repos requiring OAuth tokens in v0.1.
- **Rule Set Scope:** Targets a curated, documented set of high-signal OWASP/CIS-aligned container and GitHub Actions rules — clearly documented, never misrepresented as a full enterprise SAST suite.
- **LLM Role:** Explains risk in context, performs skeptic review, and drafts minimal patches; deterministic Rust rules & parsers are always the source of truth for validity and pass/fail verification.
