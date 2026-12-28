# Gateloom Site

End-to-end marketing website for [GateLoom](https://github.com/RavinLabs/GateLoom) — cross-file CI/CD & container risk verification.

## What it is

A static, client-side routed site (Vite + React 18 + TypeScript) sharing the app's dark design tokens and `lucide-react` icon theme. Real-time GitHub stars/issues/forks with graceful fallback; downloads link directly to GitHub Releases; donation opens GitHub Sponsors.

## Pages

| Path | Purpose |
|------|---------|
| `/` | Home: hero, download, why GateLoom, capabilities, comparison, donation |
| `/architecture` | System architecture, deterministic pipeline, rule catalog |
| `/features` | Capabilities, surfaces (CLI/TUI/Desktop/Web/MCP), comparison |
| `/faq` | Accordion FAQ + get-help CTA |
| `/docs` | Documentation map, quick reference, API surface |
| `/download` | Downloads linked to GitHub Releases + install from source |

## Stack

- Vite + React 18 + TypeScript
- React Router (client routes)
- Framer Motion (page transitions + scroll reveals)
- lucide-react (icons)

## Scripts

| Script | Purpose |
|--------|---------|
| `npm run dev` | Dev server (port 5174) |
| `npm run build` | `tsc --noEmit && vite build` → `dist/` |
| `npm run preview` | Preview production build |
| `npm test` | vitest |
| `npm run lint` | `tsc --noEmit` |

## Foldering (≤1,200 lines per file)

```
site/
├── public/            # logo.svg, architecture.svg, og-image.png
├── src/
│   ├── main.tsx       # React entry + router
│   ├── App.tsx        # Routes + Layout shell
│   ├── index.css      # Design tokens + utilities
│   ├── lib/           # github.ts (real-time stats, TTL cache) + test
│   ├── components/    # Topbar, Hero, Footer, Layout, DonationForm, GitHubStars
│   └── pages/         # Home, Architecture, Features, FAQ, Docs, Download
├── docs/              # ENGINEERING.md, ARCHITECTURE.md, DEPLOYMENT.md, CONTRIBUTING.md
├── index.html
├── vite.config.ts
├── tsconfig.json
└── package.json
```

## Git protocol (per AGENTS.md)

1. `build → test → commit to main → push`
2. Never commit `node_modules/`, `dist/`, `data/`, `.env`, logs.
