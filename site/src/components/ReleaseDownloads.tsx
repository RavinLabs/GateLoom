import { useEffect, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowUpRight,
  Check,
  CircleAlert,
  FileArchive,
  FileCode2,
  ShieldCheck,
} from 'lucide-react';
import {
  getLatestRelease,
  latestReleaseUrl,
  type GitHubRelease,
  type GitHubReleaseAsset,
} from '../lib/github';

export function LatestBundleButton({ className = '' }: { className?: string }) {
  const [release, setRelease] = useState<GitHubRelease | null>(null);

  useEffect(() => {
    getLatestRelease().then(setRelease);
  }, []);

  const bundle =
    release?.assets.find((asset) => /-bundle\.zip$/i.test(asset.name)) ??
    release?.assets.find((asset) => /-bundle\.tar\.gz$/i.test(asset.name));

  return (
    <a
      className={`btn btn-primary ${className}`}
      href={bundle?.browser_download_url ?? latestReleaseUrl}
    >
      <ArrowDownToLine size={16} />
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
    return (
      <div className="surface-panel flex items-center gap-3 text-sm text-muted" role="status">
        <span className="h-2 w-2 animate-pulse rounded-full bg-accent" />
        Checking the latest GitHub release…
      </div>
    );
  }

  if (!release) {
    return (
      <div className="surface-panel flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted">
          Release details are temporarily unavailable. The GitHub release page has the current files.
        </p>
        <a
          className="btn btn-outline shrink-0"
          href={latestReleaseUrl}
          target="_blank"
          rel="noopener noreferrer"
        >
          Open latest release <ArrowUpRight size={15} />
        </a>
      </div>
    );
  }

  const hasDesktop = release.assets.some((asset) =>
    /\.(exe|dmg|appimage|deb|rpm)$/i.test(asset.name),
  );

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="kicker">Latest stable release</p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-text">
            {release.name || release.tag_name}
          </h2>
        </div>
        <a
          className="footer-link text-sm font-medium"
          href={release.html_url}
          target="_blank"
          rel="noopener noreferrer"
        >
          Release notes <ArrowUpRight size={14} />
        </a>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {release.assets.map((asset) => (
          <AssetCard key={asset.name} asset={asset} />
        ))}
        {release.assets.length === 0 && (
          <div className="surface-panel text-sm text-muted md:col-span-2">
            This release has no uploaded files yet. Open the GitHub release page for source archives.
          </div>
        )}
      </div>

      <div
        className={`mt-6 flex items-start gap-3 rounded-xl border p-4 text-sm leading-6 ${
          hasDesktop
            ? 'border-green/25 bg-green/[0.06] text-green'
            : 'border-amber/25 bg-amber/[0.06] text-amber'
        }`}
      >
        {hasDesktop ? (
          <Check size={18} className="mt-0.5 shrink-0" />
        ) : (
          <CircleAlert size={18} className="mt-0.5 shrink-0" />
        )}
        <p>
          {hasDesktop
            ? 'Native desktop installer files are attached to this release.'
            : 'No native desktop installer is attached to this release. Check the bundle and source archives above, or build the desktop app from source.'}
        </p>
      </div>
    </div>
  );
}

function AssetCard({ asset }: { asset: GitHubReleaseAsset }) {
  const isBundle = asset.name.includes('-bundle.');
  const isChecksum = /checksum|sha256sums/i.test(asset.name);
  const Icon = isChecksum ? ShieldCheck : isBundle ? FileArchive : FileCode2;
  const kind = isChecksum
    ? 'Integrity checks'
    : isBundle
      ? 'Built CLI + Web app'
      : 'Source archive';

  return (
    <article className="card flex min-w-0 flex-col gap-5 hover:border-accent/40">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-accent/20 bg-accent/10 text-accent">
            <Icon size={18} />
          </span>
          <div className="min-w-0">
            <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-faint">{kind}</p>
            <h3 className="mt-0.5 break-all font-mono text-sm font-medium text-text">
              {asset.name}
            </h3>
          </div>
        </div>
        <span className="shrink-0 rounded-md border border-white/10 bg-white/[0.03] px-2 py-0.5 font-mono text-[11px] text-faint">
          {formatBytes(asset.size)}
        </span>
      </div>
      <a className="btn btn-outline w-full justify-start" href={asset.browser_download_url}>
        <ArrowDownToLine size={15} />
        <span>Download file</span>
        <span className="ml-auto font-mono text-[11px] font-normal text-faint">
          {asset.download_count.toLocaleString()} downloads
        </span>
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
