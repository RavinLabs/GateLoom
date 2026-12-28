# GateLoom project site

Static Vite + React site for the GateLoom open-source project. The site explains the real product scope, links to project documentation, and reads current GitHub stars and release assets from the public GitHub API.

## Pages

| Route | Content |
| --- | --- |
| `/` | Product overview, illustrative risk chain, workflow, comparison and feedback form |
| `/features` | Rules, interfaces and product capabilities |
| `/architecture` | Deterministic pipeline, agent roles, rule families and trust boundaries |
| `/docs` | Quick-start command and links to source documentation |
| `/download` | Actual files attached to the latest GitHub release plus source build instructions |
| `/faq` | Usage, AI, privacy, verification and download answers |
| `/about` | Project identity and design principles |

## Implementation

- React 18, React Router and TypeScript
- Vite with Tailwind CSS utilities and project design tokens
- Framer Motion for route transitions; IntersectionObserver for scroll reveals
- Lucide icons
- GitHub public API for repository stars and current release assets (five-minute cache)
- Feedback form creates a prefilled GitHub issue draft; the static site does not store submissions

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start Vite on port 5174 |
| `npm run build` | Type-check and create `dist/` |
| `npm run preview` | Preview the production build |
| `npm test` | Run site unit tests |

Every client route needs the hosting server to fall back to `index.html`. See [deployment notes](docs/DEPLOYMENT.md).
