#!/usr/bin/env node
/**
 * Generates THIRD_PARTY_NOTICES.md directly from installed package.json metadata
 * in server/ and web/. Never fabricates versions, licenses, or URLs.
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

function collectSection(workspaceName) {
  const wsDir = path.join(rootDir, workspaceName);
  const pkgPath = path.join(wsDir, 'package.json');
  const pkg = readJson(pkgPath);

  const deps = Object.keys(pkg.dependencies ?? {}).map((name) => ({ name, scope: 'runtime' }));
  const devDeps = Object.keys(pkg.devDependencies ?? {}).map((name) => ({ name, scope: 'dev' }));
  const all = [...deps, ...devDeps].sort((a, b) => a.name.localeCompare(b.name));

  const rows = [];
  for (const { name, scope } of all) {
    const installedPkgPath = path.join(wsDir, 'node_modules', name, 'package.json');
    if (!fs.existsSync(installedPkgPath)) {
      rows.push({ name, version: 'not-installed', license: 'unknown', scope, url: '' });
      continue;
    }
    const meta = readJson(installedPkgPath);
    const license =
      typeof meta.license === 'string'
        ? meta.license
        : Array.isArray(meta.licenses)
          ? meta.licenses.map((l) => l.type ?? l).join(', ')
          : meta.license?.type ?? 'unknown';
    const url = normalizeRepo(meta.repository) || meta.homepage || '';
    rows.push({ name, version: meta.version ?? 'unknown', license, scope, url });
  }

  return rows;
}

function formatTable(rows) {
  const lines = [
    '| Package | Version | Scope | License | Source |',
    '| :--- | :--- | :---: | :--- | :--- |',
  ];
  for (const r of rows) {
    const src = r.url ? `[link](${r.url})` : '—';
    lines.push(`| \`${r.name}\` | \`${r.version}\` | ${r.scope} | ${r.license} | ${src} |`);
  }
  return lines.join('\n');
}

const serverRows = collectSection('server');
const webRows = collectSection('web');
const generatedAt = new Date().toISOString().slice(0, 10);

const output = `# Third-Party Notices

Generated automatically by [\`scripts/generate-third-party-notices.mjs\`](./scripts/generate-third-party-notices.mjs) from actual installed \`package.json\` metadata in \`server/node_modules\` and \`web/node_modules\`.

- **Generated:** ${generatedAt}
- **Direct packages documented:** ${serverRows.length} (\`server/\`) + ${webRows.length} (\`web/\`)
- **Regenerate:** \`node scripts/generate-third-party-notices.mjs\`

---

## Backend Dependencies (\`server/\`)

${formatTable(serverRows)}

---

## Frontend Dependencies (\`web/\`)

${formatTable(webRows)}

---

## Optional External Services

| Service | Usage | Required? |
| :--- | :--- | :---: |
| **GitHub Public REST API** (\`api.github.com\`, \`raw.githubusercontent.com\`) | Static config file retrieval for public \`https://github.com/<owner>/<repo>\` URLs | Only for repo scans |
| **OpenAI-compatible LLM API** (configured via \`LLM_BASE_URL\`, \`LLM_API_KEY\`, \`LLM_MODEL\`) | Advisory-only cross-file risk notes (falls back cleanly to \`deterministic_fallback\`) | No |

---

## Prior-Art References (Not Bundled Code)

Gateloom does **not** include or vendor code from the tools below; they are referenced solely for honest comparison:

- [Zizmor](https://zizmor.sh/) — Rust GitHub Actions security scanner
- [StepSecurity](https://www.stepsecurity.io/) — GitHub Actions hardening & pinning platform
- [GitHub Code Scanning Autofix](https://docs.github.com/en/code-security/concepts/code-scanning/autofix-for-code-scanning) — Automated security fix suggestions

---

## Original Assets

- \`assets/logo.svg\`, \`assets/banner.svg\`, \`assets/architecture-3d.svg\`, and \`web/public/logo.svg\` are original vector SVGs created specifically for Gateloom.
`;

const outPath = path.join(rootDir, 'THIRD_PARTY_NOTICES.md');
fs.writeFileSync(outPath, output, 'utf8');
console.log(`Wrote ${outPath} (${serverRows.length} server + ${webRows.length} web direct dependencies)`);
