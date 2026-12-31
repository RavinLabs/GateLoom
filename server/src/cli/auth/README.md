# server/src/cli/auth/

CLI authentication flows and secure credential storage.

| File | Responsibility |
|---|---|
| `auth.ts` | CLI login/logout/whoami state and token verification against the GateLoom server |
| `browserLogin.ts` | Local loopback callback flow opening the browser for GitHub OAuth sign-in |
| `keychain.ts` | OS keychain credential read/write helpers (never stores raw tokens in plaintext logs) |
