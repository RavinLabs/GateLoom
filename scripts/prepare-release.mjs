#!/usr/bin/env node
/**
 * Automates GateLoom semantic version bumping, app version stamping, and
 * per-version changelog generation (`changelog/vX.Y.Z.md`) from real git commits.
 *
 * Usage:
 *   node scripts/prepare-release.mjs [--dry-run] [--bump patch|minor|major]
 */
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const bumpArgIdx = args.indexOf('--bump');
const forcedBump = bumpArgIdx >= 0 ? args[bumpArgIdx + 1] : null;

function git(cmd) {
  return execSync(`git ${cmd}`, { cwd: rootDir, encoding: 'utf8' }).trim();
}

function parseSemver(v) {
  const m = String(v).trim().replace(/^v/, '').match(/^(\d+)\.(\d+)\.(\d+)$/);
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

function compareSemver(a, b) {
  for (let i = 0; i < 3; i++) {
    if (a[i] !== b[i]) return a[i] - b[i];
  }
  return 0;
}

function findLatestVersion() {
  const candidates = [];

  // Check existing git tags
  const tags = git('tag -l "v*"').split('\n').filter(Boolean);
  for (const t of tags) {
    const p = parseSemver(t);
    if (p) candidates.push({ parts: p, tag: t });
  }

  // Check existing changelog/v*.md files (seeds at v0.4.0 if no tags exist yet)
  const clDir = path.join(rootDir, 'changelog');
  if (fs.existsSync(clDir)) {
    for (const file of fs.readdirSync(clDir)) {
      const m = file.match(/^v(\d+\.\d+\.\d+)\.md$/);
      if (m) {
        const p = parseSemver(m[1]);
        if (p) candidates.push({ parts: p, tag: tags.includes(`v${m[1]}`) ? `v${m[1]}` : null });
      }
    }
  }

  if (candidates.length === 0) return { version: '0.4.0', tag: null };
  candidates.sort((a, b) => compareSemver(b.parts, a.parts));
  const best = candidates[0];
  return {
    version: best.parts.join('.'),
    tag: tags.includes(`v${best.parts.join('.')}`) ? `v${best.parts.join('.')}` : null,
  };
}

function getCommitsSince(tag) {
  const range = tag ? `${tag}..HEAD` : '-n 20';
  const format = '%h%x09%s';
  const raw = tag ? git(`log ${range} --format="${format}"`) : git(`log ${range} --format="${format}"`);
  if (!raw) return [];
  return raw
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const [hash, ...rest] = line.split('\t');
      return { hash, subject: rest.join('\t').trim() };
    })
    .filter((c) => !/^chore\(release\):/i.test(c.subject));
}

function detectBump(commits) {
  if (forcedBump && ['patch', 'minor', 'major'].includes(forcedBump)) return forcedBump;
  for (const c of commits) {
    if (/BREAKING CHANGE|^[a-z]+(\([^)]+\))?!:/i.test(c.subject)) return 'major';
  }
  for (const c of commits) {
    if (/^feat(\([^)]+\))?:/i.test(c.subject)) return 'minor';
  }
  return 'patch';
}

function bumpVersion(ver, kind) {
  const [maj, min, pat] = parseSemver(ver);
  if (kind === 'major') return `${maj + 1}.0.0`;
  if (kind === 'minor') return `${maj}.${min + 1}.0`;
  return `${maj}.${min}.${pat + 1}`;
}

function groupCommits(commits) {
  const groups = { Added: [], Fixed: [], Changed: [], Maintenance: [] };
  for (const c of commits) {
    const entry = `- ${c.subject} (\`${c.hash}\`)`;
    if (/^feat(\([^)]+\))?:/i.test(c.subject)) groups.Added.push(entry);
    else if (/^fix(\([^)]+\))?:/i.test(c.subject)) groups.Fixed.push(entry);
    else if (/^(refactor|perf|style)(\([^)]+\))?:/i.test(c.subject)) groups.Changed.push(entry);
    else groups.Maintenance.push(entry);
  }
  return groups;
}

function buildVersionMd(tag, date, commits, prevVersion) {
  const groups = groupCommits(commits);
  const lines = [
    `# GateLoom \`${tag}\``,
    '',
    `- **Date:** ${date}`,
    `- **Previous version:** \`v${prevVersion}\``,
    `- **Commits included:** ${commits.length}`,
    '',
  ];
  for (const [heading, items] of Object.entries(groups)) {
    if (items.length === 0) continue;
    lines.push(`## ${heading}`, '', ...items, '');
  }
  return lines.join('\n');
}

function stampPackageJson(relPath, nextVersion) {
  const full = path.join(rootDir, relPath);
  if (!fs.existsSync(full)) return;
  const raw = fs.readFileSync(full, 'utf8');
  const updated = raw.replace(/"version":\s*"[^"]+"/, `"version": "${nextVersion}"`);
  if (!dryRun) fs.writeFileSync(full, updated, 'utf8');
}

function stampHealthVersion(nextVersion) {
  const full = path.join(rootDir, 'server/src/app.ts');
  if (!fs.existsSync(full)) return;
  const raw = fs.readFileSync(full, 'utf8');
  const updated = raw.replace(/version:\s*'[^']+'/, `version: '${nextVersion}'`);
  if (!dryRun) fs.writeFileSync(full, updated, 'utf8');
}

function stampReadmeVersion(nextTag) {
  const full = path.join(rootDir, 'README.md');
  if (!fs.existsSync(full)) return;
  const raw = fs.readFileSync(full, 'utf8');
  const updated = raw.replace(
    /img\.shields\.io\/badge\/version-v[0-9]+\.[0-9]+\.[0-9]+(-[A-Za-z0-9.]+)?-/g,
    `img.shields.io/badge/version-${nextTag}-`,
  );
  if (updated !== raw && !dryRun) fs.writeFileSync(full, updated, 'utf8');
}

function updateChangelogIndex(tag, date, summary) {
  const readmePath = path.join(rootDir, 'changelog/README.md');
  if (fs.existsSync(readmePath)) {
    const raw = fs.readFileSync(readmePath, 'utf8');
    const marker = '| **`Unreleased`** | — | Pending changes for next release | [UNRELEASED.md](./UNRELEASED.md) |';
    const row = `| **\`${tag}\`** | ${date} | ${summary.replace(/\|/g, '/')} | [${tag}.md](./${tag}.md) |`;
    if (raw.includes(marker) && !raw.includes(`[${tag}.md]`)) {
      const updated = raw.replace(marker, `${marker}\n${row}`);
      if (!dryRun) fs.writeFileSync(readmePath, updated, 'utf8');
    }
  }
  const rootCl = path.join(rootDir, 'CHANGELOG.md');
  if (fs.existsSync(rootCl)) {
    const raw = fs.readFileSync(rootCl, 'utf8');
    const marker = '- **[Unreleased](./changelog/UNRELEASED.md)** — In progress on `main`';
    const line = `- **[${tag}](./changelog/${tag}.md)** (${date}) — ${summary}`;
    if (raw.includes(marker) && !raw.includes(`./changelog/${tag}.md`)) {
      const updated = raw.replace(marker, `${marker}\n${line}`);
      if (!dryRun) fs.writeFileSync(rootCl, updated, 'utf8');
    }
  }
}

const latest = findLatestVersion();
const commits = getCommitsSince(latest.tag);
if (commits.length === 0) {
  console.log('RELEASE_SKIP=true');
  console.log('No new non-release commits since', latest.tag ?? `v${latest.version}`);
  process.exit(0);
}

const kind = detectBump(commits);
const nextVersion = bumpVersion(latest.version, kind);
const nextTag = `v${nextVersion}`;
const today = new Date().toISOString().slice(0, 10);
const summary = commits[0].subject.slice(0, 88);

const md = buildVersionMd(nextTag, today, commits, latest.version);

if (!dryRun) {
  fs.mkdirSync(path.join(rootDir, 'changelog'), { recursive: true });
  fs.writeFileSync(path.join(rootDir, 'changelog', `${nextTag}.md`), md, 'utf8');
  updateChangelogIndex(nextTag, today, summary);
  stampPackageJson('server/package.json', nextVersion);
  stampPackageJson('web/package.json', nextVersion);
  stampPackageJson('desktop/package.json', nextVersion);
  stampHealthVersion(nextVersion);
  stampReadmeVersion(nextTag);
}

// Emit machine-readable values for GitHub Actions
console.log(`RELEASE_SKIP=false`);
console.log(`PREV_VERSION=${latest.version}`);
console.log(`NEXT_VERSION=${nextVersion}`);
console.log(`NEXT_TAG=${nextTag}`);
console.log(`BUMP=${kind}`);
console.log(`COMMIT_COUNT=${commits.length}`);
if (dryRun) {
  console.log('--- DRY RUN PREVIEW ---');
  console.log(md);
}
