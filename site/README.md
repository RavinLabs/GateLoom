# Gateloom Marketing Site

Static marketing website for [GateLoom](https://github.com/RavinLabs/GateLoom) — cross-file CI/CD & container risk verification.

## Stack

- Vite + React 18 + TypeScript
- React Router (client-side routes)
- Framer Motion (page transitions + scroll reveals)
- lucide-react (icons)
- Same dark design tokens as the `web/` app

## Pages

- `/` — Home: hero, download, why GateLoom, capabilities, honest comparison, donation
- `/architecture` — System architecture, deterministic pipeline, rule catalog
- `/features` — Capabilities, surfaces (CLI/TUI/Desktop/Web/MCP), comparison
- `/faq` — Frequently asked questions
- `/docs` — Documentation map, quick reference, API surface
- `/download` — Downloads linked directly to GitHub Releases

## Scripts

| Script | Purpose |
|--------|---------|
| `npm run dev` | Start dev server (port 5174) |
| `npm run build` | `tsc --noEmit && vite build` → `dist/` |
| `npm run preview` | Preview production build |
| `npm test` | Run vitest |
| `npm run lint` | Type check |

## Real-time data

`src/lib/github.ts` fetches stars/issues/forks for `RavinLabs/GateLoom` from the GitHub API with a 5-minute TTL cache, degrading gracefully when offline or rate-limited.

## Git protocol (per AGENTS.md)

1. `build → test → commit to main → push`
2. Never commit `node_modules/`, `dist/`, `data/`, `.env`, logs.
