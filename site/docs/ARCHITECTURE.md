# Site Architecture — Gateloom

## Overview

Single-page application shell with client-side routing. The `Layout` wrapper
provides a sticky topbar, footer, framer-motion route transitions, and an
IntersectionObserver-based scroll-reveal system. Every page mounts inside
`Layout` via `react-router-dom` `Outlet`.

## Layer map

```
src/main.tsx        → React 18 entry, renders <App> in BrowserRouter
src/App.tsx         → Route definitions, all under <Layout>
src/components/Layout.tsx   → Shell: Topbar + main + Footer, motion transitions
src/components/Topbar.tsx   → Sticky nav, mobile drawer, live GitHub stats
src/components/Hero.tsx     → Landing hero + download section
src/components/Footer.tsx   → Site footer, legal/community links
src/components/GitHubStars.tsx → Real-time stars/issues/forks (TTL cache)
src/components/DonationForm.tsx → On-site donation (opens GitHub Sponsors)
src/pages/*.tsx   → Home, Architecture, Features, FAQ, Docs, Download
src/lib/github.ts → GitHub API fetcher with 5-minute TTL cache
src/index.css     → Dark design tokens + utilities (mirrors web/app theme)
```

## Data flow

GitHub stats flow: `github.ts` → `fetchJson` (8s timeout, TTL cache) →
`GitHubStars` component → renders live counts or falls back to placeholders.
No build-time data fetching; everything is client-side.

## Animations

- Route transitions: `framer-motion` `AnimatePresence` (fade + slide).
- Scroll reveal: IntersectionObserver at 12% threshold, `reveal` CSS class.
- Reduced motion: `prefers-reduced-motion` disables all transitions.

## Assets

`public/logo.svg`, `public/architecture.svg`, `public/og-image.png` copied
from the root `assets/` folder. `index.html` sets `theme-color`, OG/Twitter
meta tags, and preconnects to `api.github.com`.
