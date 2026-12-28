# Engineering Standards — Gateloom Site

Web developer standards for the marketing site. Mirrors the root `AGENTS.md`
where applicable and adds frontend-specific gates.

## 1. File size

Every source file must stay **≤ 1,200 lines** (target ≤ 250 for docs and
single-responsibility modules). Split larger files by concern before committing.

## 2. Build + test gate (every change)

```
cd site
npm run build     # tsc --noEmit && vite build  (must be green)
npm test          # vitest                      (must pass)
npm run lint      # tsc --noEmit                (must pass)
git commit        # only on green
git push          # to main
```

Never commit a red build or a failing test.

## 3. `.gitignore` is law

Never commit `node_modules/`, `dist/`, `data/`, `.env`, `.env.local`, logs, or
coverage. If an ignored file must ship, fix `.gitignore` deliberately in its
own commit.

## 4. Code style

- TypeScript `strict: true`, no `any` without a documented reason.
- One component per file; export named components from `pages/` and `components/`.
- Keep design tokens in `src/index.css` (dark theme matching the `web/` app).
- Use `framer-motion` for page transitions and scroll reveals; respect
  `prefers-reduced-motion`.
- All interactive elements: keyboard accessible, visible `:focus-visible`,
  `aria-label` on icon buttons, skip-to-content link.
- Images: `loading="lazy"`, `alt` text, width/height to prevent layout shift.

## 5. Dependencies

Production: `react`, `react-dom`, `react-router-dom`, `framer-motion`,
`lucide-react`. Dev: `vite`, `typescript`, `vitest`, `@vitejs/plugin-react`.
Add new production dependencies only with a documented reason.

## 6. Real-time data

`src/lib/github.ts` fetches `RavinLabs/GateLoom` stats from the GitHub API with
a 5-minute TTL cache. It must degrade gracefully (null → fallback UI) when
offline or rate-limited; never crash the site.

## 7. Commit messages

Use conventional commits scoped to the site:

```
feat(site): add architecture page
fix(site): handle GitHub API rate limit
docs(site): add deployment guide
```
