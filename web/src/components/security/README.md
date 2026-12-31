# components/security/

Security verification views: findings, diffs, audit trails, chains, and scan history.

| File | Responsibility |
|---|---|
| `FindingsList.tsx` | Severity-ranked findings workspace with filters, sort, Export JSON, and detail drawer |
| `DiffPanel.tsx` | Verified Patch Diff view with KPIs, `Unified / Split` toggle, checks verified, and PR creation |
| `AuditPanel.tsx` | Tamper-evident SHA-256 audit trail with client-side chain verification and JSON/CSV export |
| `ChainList.tsx` | Cross-file risk chains list with diff/audit download links |
| `HistoryPanel.tsx` | Stored scan runs list to reload any previous scan |
| `statusClass.ts` | Shared status → CSS badge class mapping |
| `diffPanel.css`, `findingsList.css`, `panels.css` | Co-located security panel styles |
