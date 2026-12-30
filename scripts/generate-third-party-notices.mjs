#!/usr/bin/env node
/**
 * Generates THIRD_PARTY_NOTICES.md directly from installed package.json metadata
 * in server/, web/, desktop/, and site/. Never fabricates versions, licenses,
 * authors, or URLs.
 *
 * Usage: node scripts/generate-third-party-notices.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function normalizeRepo(repo) {
  if (!repo) return '';
  const raw = (typeof repo === 'string' ? repo : repo.url ?? '')
    .trim()
    .replace(/^git\+/, '')
    .replace(/\.git$/, '')
    .replace(/^ssh:\/\/git@github\.com\//, 'https://github.com/')
    .replace(/^git:\/\/github\.com\//, 'https://github.com/')
    .replace(/^github:/, 'https://github.com/');
  if (/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(raw)) {
    return `https://github.com/${raw}`;
  }
  return raw;
}

function formatAuthor(author) {
  if (!author) return '—';
  if (typeof author === 'string') return author.replace(/<[^>]+>/g, '').replace(/\([^)]+\)/g, '').trim() || '—';
  return (author.name ?? '').trim() || '—';
}

function extractLicense(meta) {
  if (typeof meta.license === 'string' && meta.license.trim()) return meta.license.trim();
  if (Array.isArray(meta.licenses) && meta.licenses.length > 0) {
    return meta.licenses.map((l) => (typeof l === 'string' ? l : l?.type ?? 'unknown')).join(', ');
  }
  if (meta.license?.type) return String(meta.license.type).trim();
  return 'unknown';
}

function collectSection(workspaceName) {
  const wsDir = path.join(rootDir, workspaceName);
  const pkgPath = path.join(wsDir, 'package.json');
  if (!fs.existsSync(pkgPath)) return [];
  const pkg = readJson(pkgPath);

  const deps = Object.keys(pkg.dependencies ?? {}).map((name) => ({ name, scope: 'runtime' }));
  const devDeps = Object.keys(pkg.devDependencies ?? {}).map((name) => ({ name, scope: 'dev' }));
  const all = [...deps, ...devDeps].sort((a, b) => a.name.localeCompare(b.name));

  const rows = [];
  for (const { name, scope } of all) {
    const installedPkgPath = path.join(wsDir, 'node_modules', name, 'package.json');
    if (!fs.existsSync(installedPkgPath)) {
      rows.push({ name, version: 'not-installed', license: 'unknown', scope, author: '—', url: '' });
      continue;
    }
    const meta = readJson(installedPkgPath);
    const license = extractLicense(meta);
    const url = normalizeRepo(meta.repository) || meta.homepage || '';
    const author = formatAuthor(meta.author);
    rows.push({ name, version: meta.version ?? 'unknown', license, scope, author, url });
  }

  return rows;
}

function countTransitivePackages(workspaceName) {
  const lockPath = path.join(rootDir, workspaceName, 'package-lock.json');
  if (!fs.existsSync(lockPath)) return 0;
  try {
    const lock = readJson(lockPath);
    const pkgs = Object.keys(lock.packages ?? {}).filter((k) => k.length > 0);
    return pkgs.length;
  } catch {
    return 0;
  }
}

function formatTable(rows) {
  const lines = [
    '| Package | Version | Scope | License | Author / Maintainer | Source |',
    '| :--- | :--- | :---: | :--- | :--- | :--- |',
  ];
  for (const r of rows) {
    const src = r.url ? `[link](${r.url})` : '—';
    const safeAuthor = r.author.replace(/\|/g, '\\|');
    lines.push(`| \`${r.name}\` | \`${r.version}\` | ${r.scope} | \`${r.license}\` | ${safeAuthor} | ${src} |`);
  }
  return lines.join('\n');
}

function buildLicenseSummary(allRows) {
  const counts = new Map();
  for (const r of allRows) {
    counts.set(r.license, (counts.get(r.license) ?? 0) + 1);
  }
  const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const lines = [
    '| SPDX License | Direct Package Count |',
    '| :--- | :---: |',
  ];
  for (const [lic, count] of sorted) {
    lines.push(`| \`${lic}\` | ${count} |`);
  }
  return lines.join('\n');
}

const serverRows = collectSection('server');
const webRows = collectSection('web');
const desktopRows = collectSection('desktop');
const siteRows = collectSection('site');
const allRows = [...serverRows, ...webRows, ...desktopRows, ...siteRows];
const totalDirect = allRows.length;

const serverTransitive = countTransitivePackages('server');
const webTransitive = countTransitivePackages('web');
const desktopTransitive = countTransitivePackages('desktop');
const siteTransitive = countTransitivePackages('site');

const generatedAt = new Date().toISOString().slice(0, 10);

const output = `# Third-Party Notices

Generated automatically by [\`scripts/generate-third-party-notices.mjs\`](./scripts/generate-third-party-notices.mjs) directly from installed \`package.json\` metadata and lockfiles across \`server/\`, \`web/\`, \`desktop/\`, and \`site/\`.

> Every version, license identifier, author, and source URL below is read directly from installed package metadata on disk. Nothing is fabricated or manually guessed.

- **Generated:** ${generatedAt}
- **Direct packages documented:** **${totalDirect}** (${serverRows.length} \`server/\` + ${webRows.length} \`web/\` + ${desktopRows.length} \`desktop/\` + ${siteRows.length} \`site/\`)
- **Locked dependency tree entries:** ${serverTransitive} (\`server/\`) · ${webTransitive} (\`web/\`) · ${desktopTransitive} (\`desktop/\`) · ${siteTransitive} (\`site/\`)
- **Regenerate:** \`node scripts/generate-third-party-notices.mjs\`

---

## License Summary (Direct Packages)

${buildLicenseSummary(allRows)}

---

## Backend & CLI/TUI Dependencies (\`server/\`)

${formatTable(serverRows)}

---

## Frontend Web Dependencies (\`web/\`)

${formatTable(webRows)}

---

## Desktop Runtime & Packaging (\`desktop/\`)

${formatTable(desktopRows)}

---

## Marketing & Documentation Site Dependencies (\`site/\`)

${formatTable(siteRows)}

---

## External APIs & Optional System Tools

| Component / Service | Purpose | Required? |
| :--- | :--- | :---: |
| **Node.js** | Runtime for backend server, CLI, TUI, and MCP stdio server | Yes (or bundled inside Electron) |
| **GitHub CLI (\`gh\`)** | Native system authentication, repository listing, and PR/Actions access without manual tokens | No (optional) |
| **GitHub REST & GraphQL APIs** (\`api.github.com\`, \`raw.githubusercontent.com\`) | Static config retrieval, contribution activity heatmap, PRs, and GitHub Actions control | Only for GitHub features |
| **OSV.dev Batch API** (\`api.osv.dev/v1/querybatch\`) | Real vulnerability lookups for lockfiles (\`package-lock.json\`, \`pnpm-lock.yaml\`, \`yarn.lock\`, \`requirements.txt\`, \`go.sum\`, \`Cargo.lock\`) | Only for CVE auditing |
| **OpenAI-compatible LLM APIs** (31 optional providers in catalog, user-supplied key) | Optional advisory cross-file reasoning; GateLoom runs in \`deterministic_fallback\` with no key | No (optional) |
| **Model Context Protocol (MCP)** | JSON-RPC stdio and Streamable HTTP (\`/mcp\`) integration interface | No (optional) |
| **Trivy CLI (\`trivy\`)** | Optional container image OS/layer CVE scanning when installed locally (\`gateloom image-scan\`) | No (optional) |
| **Playwright Chromium** | Optional Level 2 live browser screenshot/DOM inspection when \`GATELOOM_ENABLE_BROWSER=1\` | No (optional) |

---

## Prior-Art References (Not Bundled Code)

GateLoom does **not** include, fork, or vendor code from the tools below; they are acknowledged solely for honest technical comparison:

- [Zizmor](https://zizmor.sh/) — Rust GitHub Actions security scanner
- [StepSecurity](https://www.stepsecurity.io/) — GitHub Actions hardening & SHA pinning platform
- [GitHub Code Scanning Autofix](https://docs.github.com/en/code-security/concepts/code-scanning/autofix-for-code-scanning) — Automated security fix suggestions

---

## Original Assets

- \`assets/logo.svg\`, \`assets/banner.svg\`, \`assets/architecture-3d.svg\`, and \`web/public/logo.svg\` are original vector SVGs created for GateLoom.
- \`desktop/assets/icon.png\` and \`desktop/assets/icon.ico\` are rasterized from \`assets/logo.svg\`.

---

## Project License

GateLoom itself is licensed under the [MIT License](./LICENSE). All third-party packages listed above remain subject to their respective upstream licenses.
`;

const outPath = path.join(rootDir, 'THIRD_PARTY_NOTICES.md');
fs.writeFileSync(outPath, output, 'utf8');
console.log(
  `Wrote ${outPath} (${totalDirect} direct packages: ${serverRows.length} server + ${webRows.length} web + ${desktopRows.length} desktop + ${siteRows.length} site; lock entries: ${serverTransitive}/${webTransitive}/${desktopTransitive}/${siteTransitive})`
);
