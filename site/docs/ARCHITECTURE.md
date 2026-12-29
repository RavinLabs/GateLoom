# Site Architecture — Gateloom

## Overview

Single-page application shell with client-side routing. `Layout` provides the
sticky topbar, footer, page-specific metadata, a reading-progress indicator,
scroll-to-top control, Framer Motion page entry transitions and an
IntersectionObserver-based scroll-reveal system. Pages mount through the
`react-router-dom` `Outlet`.

## Layer map

```
src/main.tsx        → React 18 entry, renders <App> in BrowserRouter
src/App.tsx         → Route definitions, all under <Layout>
src/components/Layout.tsx   → Shared shell, metadata, motion, scroll progress and top control
src/components/Topbar.tsx   → Sticky nav, mobile menu and live GitHub stars
src/components/Hero.tsx     → Landing hero + download section
src/components/Footer.tsx   → Site footer, legal/community links
src/components/GitHubStars.tsx → Live repository star count (TTL cache)
src/pages/*.tsx   → Home, Architecture, Features, FAQ, Docs, Download, About
src/lib/github.ts → GitHub API fetcher with 5-minute TTL cache
src/index.css     → Layered Tailwind v3 design tokens and shared component classes
```

## Data flow

GitHub stars and release assets flow through `github.ts` → `fetchJson` (8s
timeout, five-minute TTL cache) → the star and download components. The star
count refreshes while the page is open. If GitHub is unavailable, the count
falls back to a GitHub link and downloads fall back to the latest release page.
No build-time data fetching; everything is client-side.

## Animations

- Route entry: `framer-motion` fade and slide transition.
- Scroll reveal: IntersectionObserver at 8% threshold, `reveal` CSS class (reveals once and unobserves).
- Reading progress and scroll-to-top control are driven by passive scroll events.
- Reduced motion: `prefers-reduced-motion` disables all transitions.

## Assets

`public/logo.svg`, `public/architecture.svg`, `public/og-image.png` copied
from the root `assets/` folder. `index.html` sets `theme-color`, OG/Twitter
meta tags, and preconnects to `api.github.com`.
