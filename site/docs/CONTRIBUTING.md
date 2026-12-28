# Contributing — Gateloom Site

## Setup

```
cd site
npm install
npm run dev      # http://localhost:5174
```

## Before you push

```
npm run lint     # tsc --noEmit   (must pass)
npm test         # vitest         (must pass)
npm run build    # vite build     (must be green)
```

Never commit a red build or failing test.

## Making changes

1. Create a branch from `main`.
2. Add or edit files under `src/` (components, pages, lib).
3. Keep every file ≤ 1,200 lines; split by concern.
4. Update `docs/` if behavior or standards change.
5. Commit with a conventional message scoped to `(site)`.
6. Push to `main` only on green.

## Example commit

```
feat(site): add scroll-reveal to features page
```

## Review checklist

- [ ] Build green (`npm run build`)
- [ ] Tests pass (`npm test`)
- [ ] Type check clean (`npm run lint`)
- [ ] File under 1,200 lines
- [ ] Keyboard accessible & `:focus-visible` present
- [ ] `prefers-reduced-motion` respected
