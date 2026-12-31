import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowUpRight,
  Check,
  CircleAlert,
  Cpu,
  FileArchive,
  FileCode2,
  Laptop,
  Monitor,
  ShieldCheck,
  Sparkles,
  Terminal,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  detectClientPlatform,
  formatBytes,
  formatOsLabel,
  groupReleaseAssets,
  hasDesktopInstallers,
  pickRecommendedAsset,
  type ClientPlatform,
  type ParsedAsset,
} from '../lib/downloads';
import {
  getLatestDesktopRelease,
  getLatestRelease,
  latestReleaseUrl,
  type GitHubRelease,
} from '../lib/github';

const DEFAULT_CLIENT: ClientPlatform = {
  os: 'unknown',
  arch: 'unknown',
  preferredLinuxFormat: 'deb',
  label: 'Auto-detect',
};

function useClientPlatform(): ClientPlatform {
  const [client, setClient] = useState<ClientPlatform>(DEFAULT_CLIENT);

  useEffect(() => {
    let alive = true;
    detectClientPlatform().then((detected) => {
      if (alive) setClient(detected);
    });
    return () => {
      alive = false;
    };
  }, []);

  return client;
}

export function LatestBundleButton({ className = '' }: { className?: string }) {
  const client = useClientPlatform();
  const [release, setRelease] = useState<GitHubRelease | null>(null);

  useEffect(() => {
    let alive = true;
    getLatestDesktopRelease().then((data) => {
      if (alive) setRelease(data);
    });
    return () => {
      alive = false;
    };
  }, []);

  const recommended = useMemo(() => {
    if (!release) return null;
    return pickRecommendedAsset(release.assets, client);
  }, [release, client]);

  const label = recommended
    ? `Download ${release?.tag_name} · ${formatOsLabel(recommended.os === 'any' ? client.os : recommended.os)} ${recommended.formatLabel}`
    : release
      ? `Download ${release.tag_name}`
      : 'Download GateLoom';

  return (
    <Link className={`btn btn-primary ${className}`} to="/download">
      <ArrowDownToLine size={16} />
      {label}
    </Link>
  );
}

type OsFilter = 'all' | 'linux' | 'windows' | 'macos';

export function ReleaseDownloads() {
  const client = useClientPlatform();
  const [latestRelease, setLatestRelease] = useState<GitHubRelease | null>(null);
  const [desktopRelease, setDesktopRelease] = useState<GitHubRelease | null>(null);
  const [loading, setLoading] = useState(true);
  const [osFilter, setOsFilter] = useState<OsFilter>('all');

  useEffect(() => {
    let alive = true;
    Promise.all([getLatestRelease(), getLatestDesktopRelease()]).then(([latest, desktop]) => {
      if (!alive) return;
      setLatestRelease(latest);
      setDesktopRelease(desktop ?? latest);
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, []);

  const activeDesktopRelease = desktopRelease ?? latestRelease;
  const archiveRelease = latestRelease ?? desktopRelease;

  const groupedDesktop = useMemo(
    () => groupReleaseAssets(activeDesktopRelease?.assets ?? []),
    [activeDesktopRelease],
  );
  const groupedArchives = useMemo(
    () => groupReleaseAssets(archiveRelease?.assets ?? []),
    [archiveRelease],
  );
  const desktopChecksums = useMemo(
    () => groupedDesktop.checksums.filter((c) => /desktop/i.test(c.asset.name)),
    [groupedDesktop],
  );
  const recommended = useMemo(
    () => (activeDesktopRelease ? pickRecommendedAsset(activeDesktopRelease.assets, client) : null),
    [activeDesktopRelease, client],
  );

  const hasDesktop = Boolean(activeDesktopRelease && hasDesktopInstallers(activeDesktopRelease.assets));
  const usingOlderDesktopRelease =
    Boolean(latestRelease && activeDesktopRelease && latestRelease.tag_name !== activeDesktopRelease.tag_name);

  if (loading) {
    return (
      <div className="surface-panel flex items-center gap-3 text-sm text-muted" role="status">
        <span className="h-2 w-2 animate-pulse rounded-full bg-accent" />
        Detecting your platform and checking GitHub releases…
      </div>
    );
  }

  if (!latestRelease && !desktopRelease) {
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

  const tabs: Array<{ id: OsFilter; label: string; count: number }> = [
    {
      id: 'all',
      label: 'All platforms',
      count: groupedDesktop.linux.length + groupedDesktop.windows.length + groupedDesktop.macos.length,
    },
    { id: 'linux', label: 'Linux', count: groupedDesktop.linux.length },
    { id: 'windows', label: 'Windows', count: groupedDesktop.windows.length },
    { id: 'macos', label: 'macOS', count: groupedDesktop.macos.length },
  ];

  const allSections: Array<{ id: Exclude<OsFilter, 'all'>; title: string; subtitle: string; items: ParsedAsset[]; icon: typeof Terminal }> = [
    {
      id: 'linux',
      title: 'Linux',
      subtitle: 'Debian/Ubuntu (.deb), Fedora/RHEL (.rpm), and portable .AppImage — x64 & ARM64',
      items: groupedDesktop.linux,
      icon: Terminal,
    },
    {
      id: 'windows',
      title: 'Windows',
      subtitle: 'NSIS setup installer (.exe) with per-user or all-users install — x64 & ARM64',
      items: groupedDesktop.windows,
      icon: Monitor,
    },
    {
      id: 'macos',
      title: 'macOS',
      subtitle: 'Disk image (.dmg) and app archive (.zip) — Apple Silicon (ARM64) & Intel (x64)',
      items: groupedDesktop.macos,
      icon: Laptop,
    },
  ];
  const sections = allSections.filter((sec) => sec.items.length > 0 && (osFilter === 'all' || osFilter === sec.id));

  return (
    <div className="space-y-10">
      {/* Recommended for your PC card */}
      {recommended && activeDesktopRelease && (
        <div className="relative overflow-hidden rounded-2xl border border-accent/40 bg-gradient-to-br from-accent/[0.10] via-surface/90 to-bg p-6 shadow-xl shadow-accent/[0.06] sm:p-8">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/40 bg-accent/15 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-accent">
                  <Sparkles size={12} /> Recommended for your PC
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 font-mono text-[11px] text-muted">
                  <Cpu size={12} className="text-accent" />
                  Detected: {client.label}
                </span>
                <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 font-mono text-[11px] text-text">
                  {activeDesktopRelease.tag_name}
                </span>
              </div>

              <h2 className="mt-4 text-2xl font-semibold tracking-tight text-text sm:text-3xl">
                {recommended.title}
              </h2>
              <p className="mt-2 max-w-xl text-sm leading-6 text-muted">
                {recommended.description}
              </p>
              <p className="mt-3 break-all font-mono text-xs text-faint">
                {recommended.asset.name} · {formatBytes(recommended.asset.size)} ·{' '}
                {recommended.asset.download_count.toLocaleString()} downloads
              </p>
            </div>

            <div className="flex shrink-0 flex-col gap-2.5 sm:flex-row lg:flex-col">
              <a
                className="btn btn-primary min-h-[48px] justify-center px-6 text-sm"
                href={recommended.asset.browser_download_url}
              >
                <ArrowDownToLine size={17} />
                Download {recommended.formatLabel} ({recommended.archLabel})
              </a>
              <a
                className="btn btn-ghost justify-center text-xs"
                href={activeDesktopRelease.html_url}
                target="_blank"
                rel="noopener noreferrer"
              >
                Release notes ({activeDesktopRelease.tag_name}) <ArrowUpRight size={13} />
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Release version status banner */}
      {usingOlderDesktopRelease && latestRelease && activeDesktopRelease && (
        <div className="flex items-start gap-3 rounded-xl border border-amber/25 bg-amber/[0.06] p-4 text-xs leading-6 text-amber sm:text-sm">
          <CircleAlert size={18} className="mt-0.5 shrink-0" />
          <p>
            Desktop installers below are from the latest packaged desktop release{' '}
            <strong className="font-mono text-text">{activeDesktopRelease.tag_name}</strong> while{' '}
            <strong className="font-mono text-text">{latestRelease.tag_name}</strong> desktop binaries are not attached yet. The latest{' '}
            <strong className="font-mono text-text">{latestRelease.tag_name}</strong> CLI + Web bundles and source archives are listed below.
          </p>
        </div>
      )}

      {/* Desktop Installers Section */}
      {hasDesktop && activeDesktopRelease && (
        <div>
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="kicker">Desktop installers · {activeDesktopRelease.tag_name}</p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight text-text">
                Choose your OS &amp; architecture
              </h2>
            </div>

            <div className="flex flex-wrap gap-1.5 rounded-xl border border-white/10 bg-white/[0.02] p-1" role="tablist" aria-label="Filter installers by operating system">
              {tabs.map((tab) => {
                const active = osFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setOsFilter(tab.id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                      active
                        ? 'bg-accent text-slate-950 shadow-sm'
                        : 'text-muted hover:bg-white/[0.06] hover:text-text'
                    }`}
                  >
                    {tab.label}
                    {tab.count > 0 && (
                      <span className={`ml-1.5 font-mono text-[10px] ${active ? 'text-slate-900/70' : 'text-faint'}`}>
                        {tab.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-8">
            {sections.map((section) => {
              const Icon = section.icon;
              return (
                <div key={section.id}>
                  <div className="mb-3 flex items-center gap-2.5">
                    <span className="grid h-8 w-8 place-items-center rounded-lg border border-white/10 bg-white/[0.04] text-accent">
                      <Icon size={16} />
                    </span>
                    <div>
                      <h3 className="text-base font-semibold text-text">{section.title}</h3>
                      <p className="text-xs text-faint">{section.subtitle}</p>
                    </div>
                  </div>

                  <div className="grid gap-3.5 md:grid-cols-2 lg:grid-cols-3">
                    {section.items.map((item) => (
                      <InstallerCard
                        key={item.asset.name}
                        item={item}
                        isRecommended={recommended?.asset.name === item.asset.name}
                      />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* CLI + Web Bundles & Source Archives */}
      {archiveRelease && (
        <div>
          <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="kicker">CLI, Web &amp; Source · {archiveRelease.tag_name}</p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight text-text">
                {archiveRelease.name || archiveRelease.tag_name}
              </h2>
            </div>
            <a
              className="footer-link text-sm font-medium"
              href={archiveRelease.html_url}
              target="_blank"
              rel="noopener noreferrer"
            >
              Release notes <ArrowUpRight size={14} />
            </a>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {[...groupedArchives.archives, ...groupedArchives.checksums, ...desktopChecksums].map((item) => (
              <ArchiveCard key={`${item.asset.browser_download_url}`} item={item} />
            ))}
            {archiveRelease.assets.length === 0 && (
              <div className="surface-panel text-sm text-muted md:col-span-2">
                This release has no uploaded files yet. Open the GitHub release page for source archives.
              </div>
            )}
          </div>
        </div>
      )}

      {!hasDesktop && (
        <div className="flex items-start gap-3 rounded-xl border border-amber/25 bg-amber/[0.06] p-4 text-sm leading-6 text-amber">
          <CircleAlert size={18} className="mt-0.5 shrink-0" />
          <p>
            No native desktop installer is attached to recent releases yet. Check the bundle and source archives above, or build the desktop app from source.
          </p>
        </div>
      )}
    </div>
  );
}

function InstallerCard({ item, isRecommended }: { item: ParsedAsset; isRecommended: boolean }) {
  return (
    <article
      className={`card flex min-w-0 flex-col gap-4 transition ${
        isRecommended
          ? 'border-accent/60 bg-accent/[0.06] shadow-lg shadow-accent/[0.05]'
          : 'hover:border-accent/40'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="rounded-md border border-accent/25 bg-accent/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-accent">
            {item.formatLabel}
          </span>
          <span className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 font-mono text-[11px] text-muted">
            {item.archLabel}
          </span>
          {isRecommended && (
            <span className="inline-flex items-center gap-1 rounded-md border border-green/30 bg-green/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-green">
              <Check size={10} /> Recommended
            </span>
          )}
        </div>
        <span className="shrink-0 font-mono text-[11px] text-faint">{formatBytes(item.asset.size)}</span>
      </div>

      <div className="min-w-0">
        <h4 className="text-sm font-semibold text-text">{item.title}</h4>
        <p className="mt-1 text-xs leading-5 text-muted">{item.description}</p>
        <p className="mt-2 truncate font-mono text-[11px] text-faint" title={item.asset.name}>
          {item.asset.name}
        </p>
      </div>

      <a
        className={`btn mt-auto w-full justify-start ${isRecommended ? 'btn-primary' : 'btn-outline'}`}
        href={item.asset.browser_download_url}
      >
        <ArrowDownToLine size={15} />
        <span>Download</span>
        <span
          className={`ml-auto font-mono text-[11px] font-normal ${
            isRecommended ? 'text-slate-900/75' : 'text-faint'
          }`}
        >
          {item.asset.download_count.toLocaleString()}
        </span>
      </a>
    </article>
  );
}

function ArchiveCard({ item }: { item: ParsedAsset }) {
  const Icon =
    item.format === 'checksum' ? ShieldCheck : item.format === 'bundle' ? FileArchive : FileCode2;
  const kind =
    item.format === 'checksum'
      ? 'Integrity checks'
      : item.format === 'bundle'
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
              {item.asset.name}
            </h3>
          </div>
        </div>
        <span className="shrink-0 rounded-md border border-white/10 bg-white/[0.03] px-2 py-0.5 font-mono text-[11px] text-faint">
          {formatBytes(item.asset.size)}
        </span>
      </div>
      <a className="btn btn-outline w-full justify-start" href={item.asset.browser_download_url}>
        <ArrowDownToLine size={15} />
        <span>Download file</span>
        <span className="ml-auto font-mono text-[11px] font-normal text-faint">
          {item.asset.download_count.toLocaleString()} downloads
        </span>
      </a>
    </article>
  );
}
