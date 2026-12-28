import { useEffect, useState } from 'react';
import { ArrowDownToLine, ArrowUpRight, Check, CircleAlert, FileArchive, FileCode2, ShieldCheck } from 'lucide-react';
import { getLatestRelease, latestReleaseUrl, type GitHubRelease, type GitHubReleaseAsset } from '../lib/github';

export function LatestBundleButton({ className = '' }: { className?: string }) {
  const [release, setRelease] = useState<GitHubRelease | null>(null);

  useEffect(() => {
    getLatestRelease().then(setRelease);
  }, []);

  const bundle = release?.assets.find((asset) => /-bundle\.zip$/i.test(asset.name))
    ?? release?.assets.find((asset) => /-bundle\.tar\.gz$/i.test(asset.name));

  return (
    <a className={`btn btn-primary ${className}`} href={bundle?.browser_download_url ?? latestReleaseUrl}>
      <ArrowDownToLine size={17} />
      {bundle ? `Download ${release?.tag_name} bundle` : 'Get the latest release'}
    </a>
  );
}

export function ReleaseDownloads() {
  const [release, setRelease] = useState<GitHubRelease | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getLatestRelease().then((data) => {
      setRelease(data);
      setLoading(false);
    });
  }, []);

  if (loading) {
    return <div className="card text-sm text-muted" role="status">Checking the latest GitHub release…</div>;
  }

  if (!release) {
    return (
      <div className="card flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted">Release details are temporarily unavailable. The GitHub release page has the current files.</p>
        <a className="btn btn-outline shrink-0" href={latestReleaseUrl} target="_blank" rel="noopener noreferrer">Open latest release <ArrowUpRight size={15} /></a>
      </div>
    );
  }

  const hasDesktop = release.assets.some((asset) => /\.(exe|dmg|appimage|deb|rpm)$/i.test(asset.name));
  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[.14em] text-accent">Latest stable release</p>
          <h2 className="mt-1 text-2xl font-semibold">{release.name || release.tag_name}</h2>
        </div>
        <a className="footer-link" href={release.html_url} target="_blank" rel="noopener noreferrer">Release notes <ArrowUpRight size={14} /></a>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {release.assets.map((asset) => <AssetCard key={asset.name} asset={asset} />)}
        {release.assets.length === 0 && (
          <div className="card text-sm text-muted">This release has no uploaded files yet. Open the GitHub release page for source archives.</div>
        )}
      </div>

      <div className={`mt-5 flex items-start gap-3 rounded-xl border p-4 text-sm ${hasDesktop ? 'border-green-400/20 bg-green-400/5 text-green-200' : 'border-amber-300/20 bg-amber-300/5 text-amber-100'}`}>
        {hasDesktop ? <Check size={18} className="mt-0.5 shrink-0" /> : <CircleAlert size={18} className="mt-0.5 shrink-0" />}
        <p>{hasDesktop ? 'Native desktop installer files are attached to this release.' : 'No native desktop installer is attached to this release. Check the bundle and source archives above, or build the desktop app from source.'}</p>
      </div>
    </div>
  );
}

function AssetCard({ asset }: { asset: GitHubReleaseAsset }) {
  const isBundle = asset.name.includes('-bundle.');
  const isChecksum = /checksum|sha256sums/i.test(asset.name);
  const Icon = isChecksum ? ShieldCheck : isBundle ? FileArchive : FileCode2;
  const kind = isChecksum ? 'Integrity checks' : isBundle ? 'Compiled app bundle' : 'Source archive';

  return (
    <article className="card flex min-w-0 flex-col gap-4 border-white/10 p-5 hover:border-accent/40">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-accent"><Icon size={18} /></span>
          <div className="min-w-0">
            <p className="text-xs text-faint">{kind}</p>
            <h3 className="break-all font-mono text-sm font-medium text-text">{asset.name}</h3>
          </div>
        </div>
        <span className="shrink-0 text-xs text-faint">{formatBytes(asset.size)}</span>
      </div>
      <a className="btn btn-outline w-full" href={asset.browser_download_url}>
        <ArrowDownToLine size={15} /> Download file <span className="ml-auto text-xs text-faint">{asset.download_count.toLocaleString()} downloads</span>
      </a>
    </article>
  );
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB'];
  let value = bytes / 1024;
  let index = 0;
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024;
    index += 1;
  }
  return `${value.toFixed(value >= 10 ? 0 : 1)} ${units[index]}`;
}
