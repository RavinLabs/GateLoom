import zlib from 'node:zlib';
import type { Finding, ScannedFileInput } from '../../types.js';
import { analyzeSupplyChainBehavior } from './supplyChainBehavior.js';

export interface TarballInspectionReport {
  packageName: string;
  version: string;
  tarballUrl: string;
  compressedBytes: number;
  entriesInspected: number;
  truncated: boolean;
  findings: Finding[];
  honestScope: string;
}

const MAX_TARBALL_BYTES = 3 * 1024 * 1024; // 3 MB compressed cap
const MAX_ENTRIES = 120;
const MAX_ENTRY_BYTES = 120_000;
const TEXT_EXT_RE = /\.(json|js|mjs|cjs|ts|sh|py|md)$/i;

/** Validate npm package name (no traversal, spaces, or arbitrary URLs). */
function isValidNpmPkgName(name: string): boolean {
  return /^(?:@[a-z0-9._-]+\/)?[a-z0-9._-]+$/i.test(name.trim());
}

/**
 * Minimal read-only POSIX ustar tar extractor in memory (zero disk writes, zero execution).
 * Extracts bounded text entries suitable for static behavioral inspection.
 */
export function extractTextFilesFromTarBuffer(tarBuf: Buffer): { files: ScannedFileInput[]; truncated: boolean } {
  const files: ScannedFileInput[] = [];
  let offset = 0;
  let truncated = false;

  while (offset + 512 <= tarBuf.length) {
    const header = tarBuf.subarray(offset, offset + 512);
    // Two zero blocks signal end of archive
    if (header.every((b) => b === 0)) break;

    const nameRaw = header.subarray(0, 100).toString('utf8').replace(/\0.*$/, '');
    const prefixRaw = header.subarray(345, 500).toString('utf8').replace(/\0.*$/, '');
    const sizeOctal = header.subarray(124, 136).toString('utf8').replace(/\0.*$/, '').trim();
    const typeFlag = header[156];
    const size = parseInt(sizeOctal || '0', 8);
    offset += 512;

    if (!Number.isFinite(size) || size < 0 || offset + size > tarBuf.length) {
      truncated = true;
      break;
    }

    const fullName = prefixRaw ? `${prefixRaw}/${nameRaw}` : nameRaw;
    const isRegularFile = typeFlag === 0 || typeFlag === 48; // '\0' or '0'
    if (isRegularFile && TEXT_EXT_RE.test(fullName) && size <= MAX_ENTRY_BYTES) {
      if (files.length >= MAX_ENTRIES) {
        truncated = true;
      } else {
        const cleanPath = fullName.replace(/^package\//, '');
        const content = tarBuf.subarray(offset, offset + size).toString('utf8');
        files.push({ path: cleanPath, content });
      }
    }

    const padded = Math.ceil(size / 512) * 512;
    offset += padded;
  }

  return { files, truncated };
}

/**
 * Fetch an npm package tarball directly from `registry.npmjs.org` (strict host allowlist,
 * zero execution, zero disk writes) and run static pre-advisory behavioral analysis on its contents.
 */
export async function inspectNpmTarball(packageName: string, version = 'latest'): Promise<TarballInspectionReport> {
  const pkg = packageName.trim();
  const ver = version.trim() || 'latest';
  if (!isValidNpmPkgName(pkg)) {
    throw new Error(`Invalid npm package name: "${pkg}".`);
  }
  if (!/^[A-Za-z0-9._+-]+$/.test(ver)) {
    throw new Error(`Invalid package version: "${ver}".`);
  }

  const metaUrl = `https://registry.npmjs.org/${encodeURIComponent(pkg).replace('%40', '@')}/${encodeURIComponent(ver)}`;
  const metaRes = await fetch(metaUrl, {
    headers: { Accept: 'application/json', 'User-Agent': 'GateLoom-TarballInspector/0.62' },
    signal: AbortSignal.timeout(8_000),
  });
  if (!metaRes.ok) {
    throw new Error(`npm registry returned HTTP ${metaRes.status} for ${pkg}@${ver}.`);
  }
  const meta = (await metaRes.json()) as { version?: string; dist?: { tarball?: string } };
  const resolvedVersion = meta.version ?? ver;
  const tarballUrl = meta.dist?.tarball ?? '';
  if (!tarballUrl.startsWith('https://registry.npmjs.org/')) {
    throw new Error('Blocked non-registry tarball URL for security (allowlist: registry.npmjs.org).');
  }

  const tgzRes = await fetch(tarballUrl, {
    headers: { 'User-Agent': 'GateLoom-TarballInspector/0.62' },
    signal: AbortSignal.timeout(10_000),
  });
  if (!tgzRes.ok) {
    throw new Error(`Failed to fetch tarball (HTTP ${tgzRes.status}).`);
  }
  const contentLength = Number(tgzRes.headers.get('content-length') ?? 0);
  if (contentLength > MAX_TARBALL_BYTES) {
    throw new Error(`Tarball exceeds ${MAX_TARBALL_BYTES} byte safety cap (${contentLength} bytes).`);
  }
  const compressed = Buffer.from(await tgzRes.arrayBuffer());
  if (compressed.length > MAX_TARBALL_BYTES) {
    throw new Error(`Tarball exceeds ${MAX_TARBALL_BYTES} byte safety cap (${compressed.length} bytes).`);
  }

  const tarBuf = zlib.gunzipSync(compressed, { maxOutputLength: 20 * 1024 * 1024 });
  const { files, truncated } = extractTextFilesFromTarBuffer(tarBuf);
  const behavior = analyzeSupplyChainBehavior(files);

  return {
    packageName: pkg,
    version: resolvedVersion,
    tarballUrl,
    compressedBytes: compressed.length,
    entriesInspected: files.length,
    truncated,
    findings: behavior.findings,
    honestScope:
      'In-memory read-only inspection of up to 120 text files from registry.npmjs.org tarballs (<= 3 MB compressed). Zero scripts executed, zero files written to disk.',
  };
}
