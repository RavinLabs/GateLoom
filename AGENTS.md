# GateLoom — Standing Orders

1. **Git protocol (every change):** build → test → commit to `main` → push to
   `https://github.com/RavinLabs/GateLoom.git`. Never commit a red build.
2. **`.gitignore` is law:** never commit `node_modules/`, `dist/`, `data/`, `.env`, logs.
   If something ignored must ship, fix `.gitignore` deliberately in its own commit.
3. **External reference checkouts are read-only:** study patterns from outside this repo if needed,
   never copy code, never commit/push there. This app's docs/README never name external projects.
4. **Engineering standard:** `docs/ENGINEERING.md` (≤250 lines/file, README per folder,
   deterministic truth over LLM, honest claims matching code).
5. **Plan:** `docs/UPGRADE_PLAN.md` milestones M0–M7; P0 features only until live deployment (M6) is verified.
