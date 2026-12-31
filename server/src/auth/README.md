# server/src/auth/

Authentication, session storage, envelope encryption at rest, and per-tenant usage quotas.

| File | Responsibility |
|---|---|
| `authDb.ts` | SQLite auth tables (`users`, SHA-256 `sessions` with throttled `last_seen_at`, `email_otps`, `audit_events`, `github_installations` with cached repo lists); `WAL`, `foreign_keys = ON`, `secure_delete = ON` |
| `authCrypto.ts` | Password/token hashing, constant-time comparisons, opaque session token generation, and HMAC utilities |
| `payloadCrypto.ts` | Optional `enc:v2:` `AES-256-GCM` at-rest envelope encryption (`GATELOOM_DATA_KEY`) with per-tenant HMAC-derived keys and `tenantId` AAD binding (backwards-compatible with `enc:v1:` and plaintext) |
| `quotas.ts` | Restart-safe SQLite (`monthly_usage`) per-tenant monthly scan and LLM token quota tracker keyed by plan (`free` / `pro` / `team`), exposed via `GET /api/usage` |

Security note: never bypass tenant AAD checks or store plaintext secrets/API keys in SQLite.
