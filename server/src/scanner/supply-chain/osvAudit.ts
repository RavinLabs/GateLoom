import type { Finding, ScannedFileInput } from '../../types.js';

export interface OsvAuditResult {
  findings: Finding[];
  packagesChecked: number;
  totalPackagesFound: number;
  online: boolean;
  note?: string;
}

export interface PackageRef {
  name: string;
  version: string;
  ecosystem: 'npm' | 'PyPI' | 'Go' | 'crates.io';
  filePath: string;
}

const BATCH_SIZE = 100;
const MAX_TOTAL_PACKAGES = 500;

export function extractNpmPackagesFromLockfile(content: string, filePath = 'package-lock.json'): PackageRef[] {
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(content) as Record<string, unknown>;
  } catch {
    return [];
  }
  const seen = new Set<string>();
  const out: PackageRef[] = [];
  const add = (name: string, version: string) => {
    if (!name || !version || version.startsWith('file:') || version.startsWith('link:')) return;
    const key = `${name}@${version}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ name, version, ecosystem: 'npm', filePath });
  };
  const pkgs = parsed.packages;
  if (pkgs && typeof pkgs === 'object') {
    for (const [pkgPath, meta] of Object.entries(pkgs as Record<string, { version?: string; name?: string }>)) {
      if (!pkgPath || !meta || typeof meta.version !== 'string') continue;
      const idx = pkgPath.lastIndexOf('node_modules/');
      const name = meta.name || (idx >= 0 ? pkgPath.slice(idx + 'node_modules/'.length) : '');
      add(name, meta.version);
      if (out.length >= MAX_TOTAL_PACKAGES) return out;
    }
  }
  const deps = parsed.dependencies;
  if (out.length === 0 && deps && typeof deps === 'object') {
    for (const [name, meta] of Object.entries(deps as Record<string, { version?: string }>)) {
      if (meta && typeof meta.version === 'string') {
        add(name, meta.version);
        if (out.length >= MAX_TOTAL_PACKAGES) return out;
      }
    }
  }
  return out;
}

export function extractPnpmPackages(content: string, filePath = 'pnpm-lock.yaml'): PackageRef[] {
  const seen = new Set<string>();
  const out: PackageRef[] = [];
  for (const line of content.split(/\r?\n/)) {
    // Matches pnpm v6/v9 keys like "  zod@3.25.76:" or "  /@scope/pkg@1.2.3:"
    const m = line.match(/^\s{2,4}['"]?\/?(@?[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)?)@([0-9]+\.[0-9]+\.[0-9A-Za-z.-]+)/);
    if (!m) continue;
    const key = `${m[1]}@${m[2]}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ name: m[1], version: m[2], ecosystem: 'npm', filePath });
    if (out.length >= MAX_TOTAL_PACKAGES) break;
  }
  return out;
}

export function extractYarnPackages(content: string, filePath = 'yarn.lock'): PackageRef[] {
  const seen = new Set<string>();
  const out: PackageRef[] = [];
  const lines = content.split(/\r?\n/);
  let currentName: string | null = null;
  for (const line of lines) {
    if (/^[^\s#]/.test(line) && line.includes('@')) {
      const m = line.match(/^"?(@?[^@":\s]+)@/);
      currentName = m ? m[1] : null;
      continue;
    }
    if (currentName) {
      const vm = line.match(/^\s+version\s+"?([0-9]+\.[0-9]+\.[0-9A-Za-z.-]+)"?/);
      if (vm) {
        const key = `${currentName}@${vm[1]}`;
        if (!seen.has(key)) {
          seen.add(key);
          out.push({ name: currentName, version: vm[1], ecosystem: 'npm', filePath });
        }
        currentName = null;
        if (out.length >= MAX_TOTAL_PACKAGES) break;
      }
    }
  }
  return out;
}

export function extractPythonRequirements(content: string, filePath = 'requirements.txt'): PackageRef[] {
  const seen = new Set<string>();
  const out: PackageRef[] = [];
  for (const line of content.split(/\r?\n/)) {
    const clean = line.split('#')[0].trim();
    const m = clean.match(/^([A-Za-z0-9_.-]+)==([0-9][A-Za-z0-9._-]*)/);
    if (!m) continue;
    const key = `${m[1].toLowerCase()}@${m[2]}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ name: m[1], version: m[2], ecosystem: 'PyPI', filePath });
    if (out.length >= MAX_TOTAL_PACKAGES) break;
  }
  return out;
}

export function extractGoSumPackages(content: string, filePath = 'go.sum'): PackageRef[] {
  const seen = new Set<string>();
  const out: PackageRef[] = [];
  for (const line of content.split(/\r?\n/)) {
    const m = line.trim().match(/^(\S+)\s+(v[0-9]+\.[0-9]+\.[0-9A-Za-z.-]+)(?:\/go\.mod)?\s+h1:/);
    if (!m) continue;
    const key = `${m[1]}@${m[2]}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ name: m[1], version: m[2], ecosystem: 'Go', filePath });
    if (out.length >= MAX_TOTAL_PACKAGES) break;
  }
  return out;
}

export function extractCargoLockPackages(content: string, filePath = 'Cargo.lock'): PackageRef[] {
  const seen = new Set<string>();
  const out: PackageRef[] = [];
  let name: string | null = null;
  for (const line of content.split(/\r?\n/)) {
    if (line.trim() === '[[package]]') {
      name = null;
      continue;
    }
    const nm = line.match(/^name\s*=\s*"([^"]+)"/);
    if (nm) {
      name = nm[1];
      continue;
    }
    if (name) {
      const vm = line.match(/^version\s*=\s*"([^"]+)"/);
      if (vm) {
        const key = `${name}@${vm[1]}`;
        if (!seen.has(key)) {
          seen.add(key);
          out.push({ name, version: vm[1], ecosystem: 'crates.io', filePath });
        }
        name = null;
        if (out.length >= MAX_TOTAL_PACKAGES) break;
      }
    }
  }
  return out;
}

export function collectAllPackagesFromInputs(inputs: ScannedFileInput[]): { checked: PackageRef[]; totalFound: number } {
  const all: PackageRef[] = [];
  for (const f of inputs) {
    const base = f.path.toLowerCase().split('/').pop() ?? '';
    if (base === 'package-lock.json') all.push(...extractNpmPackagesFromLockfile(f.content, f.path));
    else if (base === 'pnpm-lock.yaml') all.push(...extractPnpmPackages(f.content, f.path));
    else if (base === 'yarn.lock') all.push(...extractYarnPackages(f.content, f.path));
    else if (base === 'requirements.txt') all.push(...extractPythonRequirements(f.content, f.path));
    else if (base === 'go.sum') all.push(...extractGoSumPackages(f.content, f.path));
    else if (base === 'cargo.lock') all.push(...extractCargoLockPackages(f.content, f.path));
  }
  return { checked: all.slice(0, MAX_TOTAL_PACKAGES), totalFound: all.length };
}

export function collectPackagesFromInputs(inputs: ScannedFileInput[]): PackageRef[] {
  return collectAllPackagesFromInputs(inputs).checked;
}

/**
 * Batch-queries the free, unauthenticated OSV.dev vulnerability API across npm, PyPI,
 * Go, and crates.io lockfiles (paginated up to 500 packages). Gracefully offline-safe.
 */
export async function runOsvLockfileAudit(inputs: ScannedFileInput[]): Promise<OsvAuditResult> {
  const { checked: packages, totalFound } = collectAllPackagesFromInputs(inputs);
  if (packages.length === 0) {
    return { findings: [], packagesChecked: 0, totalPackagesFound: 0, online: true, note: 'No supported lockfile packages found' };
  }
  try {
    const findings: Finding[] = [];
    for (let offset = 0; offset < packages.length; offset += BATCH_SIZE) {
      const batch = packages.slice(offset, offset + BATCH_SIZE);
      const res = await fetch('https://api.osv.dev/v1/querybatch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          queries: batch.map((p) => ({
            package: { name: p.name, ecosystem: p.ecosystem },
            version: p.version,
          })),
        }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) {
        return {
          findings,
          packagesChecked: offset,
          totalPackagesFound: totalFound,
          online: false,
          note: `OSV API HTTP ${res.status}`,
        };
      }
      const data = (await res.json()) as { results?: Array<{ vulns?: Array<{ id?: string; summary?: string }> }> };
      const results = data.results ?? [];
      for (let i = 0; i < Math.min(results.length, batch.length); i++) {
        const vulns = results[i]?.vulns ?? [];
        if (vulns.length === 0) continue;
        const pkg = batch[i];
        const ids = vulns.map((v) => v.id).filter((id): id is string => Boolean(id)).slice(0, 5);
        const summary = vulns.find((v) => v.summary)?.summary ?? `${vulns.length} known advisory(s)`;
        findings.push({
          id: `osv-${pkg.ecosystem.toLowerCase()}-${pkg.name.replace(/[^a-z0-9]/gi, '-')}-${pkg.version}`,
          ruleId: 'OSV-CVE',
          severity: vulns.length >= 3 ? 'high' : 'medium',
          title: `Vulnerable ${pkg.ecosystem} dependency: ${pkg.name}@${pkg.version}`,
          filePath: pkg.filePath,
          line: 1,
          snippet: `${pkg.name}@${pkg.version} (${ids.join(', ')})`,
          description: `OSV.dev reported ${vulns.length} known vulnerability advisory(s) for ${pkg.name}@${pkg.version}: ${summary}.`,
          remediationHint: `Upgrade ${pkg.name} to a patched version and regenerate ${pkg.filePath}.`,
          status: 'manual_review',
          meta: { ecosystem: pkg.ecosystem, package: pkg.name, version: pkg.version, advisories: ids.join(',') },
        });
      }
    }
    return { findings, packagesChecked: packages.length, totalPackagesFound: totalFound, online: true };
  } catch (err) {
    return {
      findings: [],
      packagesChecked: 0,
      totalPackagesFound: totalFound,
      online: false,
      note: err instanceof Error ? err.message : 'OSV lookup failed',
    };
  }
}
