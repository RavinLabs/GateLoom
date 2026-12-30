import type { Finding, ScannedFileInput } from '../types.js';

export interface OsvAuditResult {
  findings: Finding[];
  packagesChecked: number;
  online: boolean;
  note?: string;
}

interface PackageRef {
  name: string;
  version: string;
}

const MAX_PACKAGES = 120;

export function extractNpmPackagesFromLockfile(content: string): PackageRef[] {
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
    out.push({ name, version });
  };

  // lockfileVersion 2/3: `packages` map
  const pkgs = parsed.packages;
  if (pkgs && typeof pkgs === 'object') {
    for (const [pkgPath, meta] of Object.entries(pkgs as Record<string, { version?: string; name?: string }>)) {
      if (!pkgPath || !meta || typeof meta.version !== 'string') continue;
      const idx = pkgPath.lastIndexOf('node_modules/');
      const name = meta.name || (idx >= 0 ? pkgPath.slice(idx + 'node_modules/'.length) : '');
      add(name, meta.version);
      if (out.length >= MAX_PACKAGES) return out;
    }
  }

  // Fallback: lockfileVersion 1 `dependencies` map
  const deps = parsed.dependencies;
  if (out.length === 0 && deps && typeof deps === 'object') {
    for (const [name, meta] of Object.entries(deps as Record<string, { version?: string }>)) {
      if (meta && typeof meta.version === 'string') {
        add(name, meta.version);
        if (out.length >= MAX_PACKAGES) return out;
      }
    }
  }
  return out;
}

/**
 * Batch-queries the free, unauthenticated OSV.dev vulnerability API for real CVEs
 * found in lockfiles (currently package-lock.json). Gracefully degrades when offline.
 */
export async function runOsvLockfileAudit(inputs: ScannedFileInput[]): Promise<OsvAuditResult> {
  const lockfile = inputs.find((f) => f.path.toLowerCase().endsWith('package-lock.json'));
  if (!lockfile) {
    return { findings: [], packagesChecked: 0, online: true, note: 'No package-lock.json scanned' };
  }
  const packages = extractNpmPackagesFromLockfile(lockfile.content);
  if (packages.length === 0) {
    return { findings: [], packagesChecked: 0, online: true, note: 'No locked npm packages parsed' };
  }
  try {
    const res = await fetch('https://api.osv.dev/v1/querybatch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        queries: packages.map((p) => ({
          package: { name: p.name, ecosystem: 'npm' },
          version: p.version,
        })),
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      return { findings: [], packagesChecked: 0, online: false, note: `OSV API HTTP ${res.status}` };
    }
    const data = (await res.json()) as { results?: Array<{ vulns?: Array<{ id?: string; summary?: string }> }> };
    const findings: Finding[] = [];
    const results = data.results ?? [];
    for (let i = 0; i < Math.min(results.length, packages.length); i++) {
      const vulns = results[i]?.vulns ?? [];
      if (vulns.length === 0) continue;
      const pkg = packages[i];
      const ids = vulns.map((v) => v.id).filter((id): id is string => Boolean(id)).slice(0, 5);
      const summary = vulns.find((v) => v.summary)?.summary ?? `${vulns.length} known advisory(s)`;
      findings.push({
        id: `osv-${pkg.name.replace(/[^a-z0-9]/gi, '-')}-${pkg.version}`,
        ruleId: 'OSV-CVE',
        severity: vulns.length >= 3 ? 'high' : 'medium',
        title: `Vulnerable npm dependency: ${pkg.name}@${pkg.version}`,
        filePath: lockfile.path,
        line: 1,
        snippet: `${pkg.name}@${pkg.version} (${ids.join(', ')})`,
        description: `OSV.dev reported ${vulns.length} known vulnerability advisory(s) for ${pkg.name}@${pkg.version}: ${summary}.`,
        remediationHint: `Upgrade ${pkg.name} to a patched version via npm update ${pkg.name} and re-run lockfile audit.`,
        status: 'manual_review',
        meta: { package: pkg.name, version: pkg.version, advisories: ids.join(',') },
      });
    }
    return {
      findings,
      packagesChecked: packages.length,
      online: true,
    };
  } catch (err) {
    return {
      findings: [],
      packagesChecked: 0,
      online: false,
      note: err instanceof Error ? err.message : 'OSV lookup failed',
    };
  }
}
