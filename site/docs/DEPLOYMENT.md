# Deployment — Gateloom Site

The site is a Vite static build. Output goes to `site/dist/` (gitignored).

## Build

```
cd site
npm install
npm run build   # tsc --noEmit && vite build → dist/
```

## Preview locally

```
npm run preview   # serves dist/ on localhost
```

## Deploy options

The `dist/` folder is static HTML/JS/CSS and can be hosted on a static host
that supports a single-page application fallback, such as Vercel, Netlify,
Cloudflare Pages, Render Static Sites, or an S3 bucket behind CloudFront.

- Set `index.html` as the fallback for all routes (client-side routing).
- Set `Cache-Control` headers: long-lived for hashed assets in `dist/assets/`,
  no-cache for `dist/index.html`.
- The site preconnects to `api.github.com` and reads the public repository's
  star count and latest release assets at runtime. Requests are cached in
  memory for five minutes. If GitHub is unavailable or rate-limits the site,
  the download page links to the release page and the star counter shows an
  unavailable state.

## Environment

No build-time environment variables are required. The GitHub API is called at
runtime in the browser; no API key is used (public, rate-limited endpoint).
