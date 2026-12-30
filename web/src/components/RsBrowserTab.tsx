import { createElement, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  ExternalLink,
  Globe,
  Home,
  Lock,
  Minus,
  MoreHorizontal,
  Plus,
  RotateCw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import './browserTab.css';

interface HeaderCheckItem {
  id: string;
  label: string;
  status: 'pass' | 'warn' | 'fail';
  value: string | null;
  detail: string;
  remediation: string;
}

interface BrowserHeaderScanReport {
  url: string;
  finalUrl: string;
  statusCode: number;
  durationMs: number;
  grade: 'A' | 'B' | 'C' | 'D' | 'F';
  score: number;
  https: boolean;
  checks: HeaderCheckItem[];
  headers: Record<string, string>;
  scannedAt: string;
}

interface BrowserStatus {
  level1: boolean;
  level2Enabled: boolean;
  mode: 'headers' | 'playwright';
}

const BOOKMARKS = [
  { name: 'GateLoom', url: 'https://gateloom.averqel.com' },
  { name: 'GitHub', url: 'https://github.com' },
  { name: 'GitHub Docs', url: 'https://docs.github.com' },
  { name: 'OWASP Headers', url: 'https://owasp.org/www-project-secure-headers/' },
];

const KNOWN_NO_EMBED_HOSTS = new Set([
  'github.com',
  'www.github.com',
  'docs.github.com',
  'google.com',
  'www.google.com',
  'x.com',
  'twitter.com',
  'gitlab.com',
]);

function detectFrameBlock(activeUrl: string, report: BrowserHeaderScanReport | null): string | null {
  if (!activeUrl) return null;
  if (report && report.headers) {
    const xfo = (report.headers['x-frame-options'] ?? '').trim();
    if (/^(deny|sameorigin)/i.test(xfo)) {
      return `X-Frame-Options: ${xfo}`;
    }
    const csp = report.headers['content-security-policy'] ?? '';
    const faMatch = csp.match(/frame-ancestors\s+([^;]+)/i);
    if (faMatch && /'none'|'self'/i.test(faMatch[1])) {
      return `Content-Security-Policy: frame-ancestors ${faMatch[1].trim()}`;
    }
  }
  try {
    const host = new URL(activeUrl).hostname.toLowerCase();
    if (KNOWN_NO_EMBED_HOSTS.has(host)) {
      return "frame-ancestors 'none' / X-Frame-Options";
    }
  } catch {
    // ignore invalid url
  }
  return null;
}

function getHistoryKey(userId?: string): string {
  return `gateloom-browser-history:${userId || 'anon'}`;
}

function readHistory(key: string): string[] {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string').slice(0, 20) : [];
  } catch {
    return [];
  }
}

function normalizeUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.includes(' ') || !trimmed.includes('.')) {
    return `https://duckduckgo.com/?q=${encodeURIComponent(trimmed)}`;
  }
  return `https://${trimmed}`;
}

export interface BrowserOpenRequest {
  url: string;
  mode: 'audit' | 'live';
  seq: number;
}

export function RsBrowserTab({
  userId,
  requestedUrl,
}: {
  userId?: string;
  requestedUrl?: BrowserOpenRequest | null;
}) {
  const isDesktop = Boolean((window as { gateloomDesktop?: { isDesktop?: boolean } }).gateloomDesktop?.isDesktop);
  const historyKey = getHistoryKey(userId);
  const [navStack, setNavStack] = useState<string[]>([]);
  const [navIndex, setNavIndex] = useState(-1);
  const [urlInput, setUrlInput] = useState('');
  const [surface, setSurface] = useState<'home' | 'live' | 'audit'>('home');
  const [zoom, setZoom] = useState(1);
  const [frameKey, setFrameKey] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [savedHistory, setSavedHistory] = useState<string[]>(() => readHistory(historyKey));
  const [status, setStatus] = useState<BrowserStatus | null>(null);
  const [report, setReport] = useState<BrowserHeaderScanReport | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const webviewRef = useRef<HTMLElement & {
    canGoBack?: () => boolean;
    canGoForward?: () => boolean;
    goBack?: () => void;
    goForward?: () => void;
    reload?: () => void;
    setZoomFactor?: (f: number) => void;
  } | null>(null);

  const activeUrl = navIndex >= 0 ? navStack[navIndex] : null;
  const canBack = navIndex > 0;
  const canForward = navIndex >= 0 && navIndex < navStack.length - 1;
  const isHttps = Boolean(activeUrl?.startsWith('https://'));

  useEffect(() => {
    setSavedHistory(readHistory(historyKey));
  }, [historyKey]);

  useEffect(() => {
    fetch('/api/browser/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: BrowserStatus | null) => d && setStatus(d))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!requestedUrl?.url) return;
    navigateTo(requestedUrl.url, requestedUrl.mode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestedUrl?.seq]);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  function pushSavedHistory(url: string) {
    setSavedHistory((prev) => {
      const next = [url, ...prev.filter((u) => u !== url)].slice(0, 20);
      try {
        localStorage.setItem(historyKey, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }

  function clearHistory() {
    setSavedHistory([]);
    setNavStack([]);
    setNavIndex(-1);
    setReport(null);
    setSurface('home');
    setMenuOpen(false);
    try {
      localStorage.removeItem(historyKey);
    } catch {
      // ignore
    }
  }

  async function auditUrl(target: string) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/browser/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: target }),
      });
      const data = (await res.json()) as BrowserHeaderScanReport & { error?: string };
      if (!res.ok) {
        setReport(null);
        setError(data.error ?? `HTTP ${res.status}`);
        return;
      }
      setReport(data);
    } catch {
      setError('Failed to scan URL security headers.');
    } finally {
      setBusy(false);
    }
  }

  function navigateTo(raw: string, nextSurface: 'live' | 'audit' = 'audit') {
    const target = normalizeUrl(raw);
    if (!target) return;
    setUrlInput(target);
    setNavStack((prev) => {
      const trimmed = prev.slice(0, navIndex + 1);
      return [...trimmed, target];
    });
    setNavIndex((i) => i + 1);
    pushSavedHistory(target);
    setSurface(nextSurface);
    setFrameKey((k) => k + 1);
    void auditUrl(target);
  }

  useEffect(() => {
    try {
      if (activeUrl) sessionStorage.setItem('gateloom-browser-active-url', activeUrl);
      else sessionStorage.removeItem('gateloom-browser-active-url');
    } catch {
      // ignore storage errors
    }
  }, [activeUrl]);

  useEffect(() => {
    if (!isDesktop || surface !== 'live') return;
    const el = webviewRef.current;
    if (!el) return;
    const onNav = (ev: Event) => {
      const nextUrl = (ev as unknown as { url?: string }).url;
      if (nextUrl && /^https?:\/\//i.test(nextUrl)) {
        setUrlInput(nextUrl);
        try {
          sessionStorage.setItem('gateloom-browser-active-url', nextUrl);
        } catch {
          // ignore
        }
      }
    };
    el.addEventListener('did-navigate', onNav);
    el.addEventListener('did-navigate-in-page', onNav);
    try {
      el.setZoomFactor?.(zoom);
    } catch {
      // ignore before guest attaches
    }
    return () => {
      el.removeEventListener('did-navigate', onNav);
      el.removeEventListener('did-navigate-in-page', onNav);
    };
  }, [isDesktop, surface, activeUrl, zoom]);

  function goBack() {
    if (isDesktop && surface === 'live' && webviewRef.current?.canGoBack?.()) {
      webviewRef.current.goBack?.();
      return;
    }
    if (!canBack) return;
    const nextIdx = navIndex - 1;
    const target = navStack[nextIdx];
    setNavIndex(nextIdx);
    setUrlInput(target);
    if (surface === 'home') setSurface('audit');
    void auditUrl(target);
  }

  function goForward() {
    if (isDesktop && surface === 'live' && webviewRef.current?.canGoForward?.()) {
      webviewRef.current.goForward?.();
      return;
    }
    if (!canForward) return;
    const nextIdx = navIndex + 1;
    const target = navStack[nextIdx];
    setNavIndex(nextIdx);
    setUrlInput(target);
    if (surface === 'home') setSurface('audit');
    void auditUrl(target);
  }

  function reload(hard = false) {
    if (isDesktop && surface === 'live' && webviewRef.current?.reload) {
      webviewRef.current.reload();
      if (hard) setReport(null);
      setMenuOpen(false);
      return;
    }
    if (!activeUrl) return;
    setFrameKey((k) => k + 1);
    if (hard) setReport(null);
    void auditUrl(activeUrl);
    setMenuOpen(false);
  }

  function goHome() {
    setSurface('home');
    setError(null);
  }

  function copyLink() {
    if (!activeUrl) return;
    navigator.clipboard?.writeText(activeUrl).catch(() => undefined);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
    setMenuOpen(false);
  }

  const gradeCls = report ? `br-grade br-grade-${report.grade.toLowerCase()}` : 'br-grade';

  return (
    <div className="br-root">
      <div className="br-chrome" ref={menuRef}>
        <button type="button" className="br-nav-btn" disabled={!canBack} onClick={goBack} title="Back" aria-label="Back">
          <ArrowLeft size={14} />
        </button>
        <button type="button" className="br-nav-btn" disabled={!canForward} onClick={goForward} title="Forward" aria-label="Forward">
          <ArrowRight size={14} />
        </button>
        <button type="button" className="br-nav-btn" disabled={!activeUrl || busy} onClick={() => reload(false)} title="Reload" aria-label="Reload">
          <RotateCw size={13} className={busy ? 'spin' : undefined} />
        </button>
        <button type="button" className={`br-nav-btn ${surface === 'home' ? 'active' : ''}`} onClick={goHome} title="Home" aria-label="Home">
          <Home size={13} />
        </button>

        <form
          className="br-omnibox"
          onSubmit={(e) => {
            e.preventDefault();
            navigateTo(urlInput, surface === 'live' ? 'live' : 'audit');
          }}
        >
          {isHttps ? (
            <Lock size={12} style={{ color: '#4ade80', flexShrink: 0 }} />
          ) : (
            <Globe size={12} style={{ color: 'var(--faint)', flexShrink: 0 }} />
          )}
          <input
            type="text"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder="Search or enter address"
            aria-label="Search or enter address"
          />
        </form>

        <button
          type="button"
          className={`br-nav-btn ${surface === 'audit' ? 'active' : ''}`}
          onClick={() => setSurface((s) => (s === 'audit' ? 'live' : 'audit'))}
          title={surface === 'audit' ? 'Switch to Live View' : 'Switch to Security Header Audit'}
          aria-label="Toggle Header Audit"
        >
          <ShieldCheck size={14} />
        </button>
        <button
          type="button"
          className={`br-nav-btn ${menuOpen ? 'active' : ''}`}
          onClick={() => setMenuOpen((v) => !v)}
          title="More browser options"
          aria-label="More browser options"
          aria-expanded={menuOpen}
        >
          <MoreHorizontal size={15} />
        </button>

        {menuOpen && (
          <div className="br-menu" role="menu">
            <div className="br-zoom-row">
              <span>Zoom</span>
              <div className="br-zoom-ctrl">
                <button type="button" className="br-zoom-btn" onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.1).toFixed(1)))} aria-label="Zoom out">
                  <Minus size={11} />
                </button>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, minWidth: 38, textAlign: 'center' }}>
                  {Math.round(zoom * 100)}%
                </span>
                <button type="button" className="br-zoom-btn" onClick={() => setZoom((z) => Math.min(2, +(z + 0.1).toFixed(1)))} aria-label="Zoom in">
                  <Plus size={11} />
                </button>
              </div>
            </div>
            <button type="button" className="br-menu-item" disabled={!activeUrl} onClick={copyLink}>
              <span>{copied ? 'Copied link' : 'Copy link'}</span>
              {copied ? <Check size={12} /> : <Copy size={12} />}
            </button>
            <button type="button" className="br-menu-item" disabled={!activeUrl} onClick={() => reload(true)}>
              <span>Hard reload</span>
              <RotateCw size={12} />
            </button>
            {activeUrl ? (
              <a className="br-menu-item" href={activeUrl} target="_blank" rel="noopener noreferrer" onClick={() => setMenuOpen(false)}>
                <span>Open in default browser</span>
                <ExternalLink size={12} />
              </a>
            ) : (
              <button type="button" className="br-menu-item" disabled>
                <span>Open in default browser</span>
                <ExternalLink size={12} />
              </button>
            )}
            <div className="br-menu-sep" />
            <div className="br-menu-label">More tools</div>
            <button
              type="button"
              className="br-menu-item"
              onClick={() => {
                setSurface('audit');
                setMenuOpen(false);
              }}
            >
              <span>Security Header Audit</span>
              <ShieldCheck size={12} />
            </button>
            <button type="button" className="br-menu-item" onClick={clearHistory}>
              <span>Clear history</span>
              <Trash2 size={12} />
            </button>
          </div>
        )}
      </div>

      <div className="br-mode-strip" style={{ gap: 8 }}>
        <span className="br-mode-pill">
          {isDesktop
            ? 'Level 2 · Electron Chromium'
            : status?.level2Enabled
              ? 'Level 2 · Headless Enabled'
              : 'Level 1 · SSRF-Safe Headers'}
        </span>
        <div
          role="group"
          aria-label="Browser surface mode"
          style={{
            position: 'relative',
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            alignItems: 'center',
            height: 24,
            minWidth: 112,
            padding: 2,
            borderRadius: 7,
            background: 'rgba(255,255,255,0.04)',
            border: '1px solid var(--border)',
          }}
        >
          <span
            aria-hidden="true"
            style={{
              position: 'absolute',
              top: 2,
              left: 2,
              width: 'calc(50% - 2px)',
              height: 'calc(100% - 4px)',
              borderRadius: 5,
              background: 'rgba(56,189,248,0.18)',
              border: '1px solid rgba(56,189,248,0.45)',
              transform: surface === 'live' ? 'translateX(100%)' : 'translateX(0%)',
              transition: 'transform 0.2s cubic-bezier(0.22, 1, 0.36, 1)',
              pointerEvents: 'none',
            }}
          />
          {(['audit', 'live'] as const).map((mode) => {
            const active = surface === mode;
            return (
              <button
                key={mode}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  if (activeUrl) navigateTo(activeUrl, mode);
                  else setSurface(mode);
                }}
                style={{
                  position: 'relative',
                  zIndex: 1,
                  height: '100%',
                  border: 'none',
                  background: 'transparent',
                  color: active ? '#e0f2fe' : '#94a3b8',
                  fontSize: 10.5,
                  fontWeight: active ? 600 : 400,
                  cursor: 'pointer',
                }}
              >
                {mode === 'audit' ? 'Audit' : 'Live'}
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <div className="error-box" role="alert" style={{ marginTop: 0 }}>
          {error}
        </div>
      )}

      {surface === 'home' && (
        <div className="br-home">
          <div className="br-home-hero">
            <ShieldCheck size={24} style={{ color: 'var(--accent)' }} />
            <h3 className="br-home-title">GateLoom Secure Browser</h3>
            <p className="br-home-sub">
              Isolated per-user session. Every URL runs through the SSRF-protected security header auditor.
            </p>
          </div>

          <div>
            <div className="sidebar-label" style={{ marginBottom: 6 }}>Quick links</div>
            <div className="br-quick-grid">
              {BOOKMARKS.map((b) => (
                <button key={b.url} type="button" className="br-quick-card" onClick={() => navigateTo(b.url, 'audit')}>
                  <span className="br-quick-name">{b.name}</span>
                  <span className="br-quick-url">{b.url}</span>
                </button>
              ))}
            </div>
          </div>

          {savedHistory.length > 0 && (
            <div>
              <div className="sidebar-label" style={{ marginBottom: 6 }}>Recent history (isolated)</div>
              <div className="br-hist-list">
                {savedHistory.map((u) => (
                  <button key={u} type="button" className="br-hist-row" onClick={() => navigateTo(u, 'audit')}>
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{u}</span>
                    <ArrowRight size={11} style={{ color: 'var(--faint)', flexShrink: 0 }} />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {surface === 'live' && (
        <>
          {activeUrl && !isDesktop && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                padding: '6px 10px',
                borderRadius: 8,
                border: '1px solid var(--border)',
                background: 'rgba(255,255,255,0.025)',
                fontSize: 11,
                color: 'var(--muted)',
              }}
            >
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                Sites with <code>X-Frame-Options</code> block iframe embeds.
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                <button
                  type="button"
                  className="btn"
                  style={{ padding: '3px 8px', fontSize: 10.5 }}
                  onClick={() => navigateTo(activeUrl, 'audit')}
                >
                  <ShieldCheck size={11} /> Audit Headers
                </button>
                <a
                  className="btn"
                  style={{ padding: '3px 8px', fontSize: 10.5, textDecoration: 'none' }}
                  href={activeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <ExternalLink size={11} /> Open
                </a>
              </span>
            </div>
          )}
          <div className="br-frame-wrap">
            {activeUrl ? (
              isDesktop ? (
                createElement('webview', {
                  key: activeUrl,
                  ref: webviewRef,
                  src: activeUrl,
                  partition: 'persist:gateloom-browser',
                  className: 'br-frame',
                  style: { width: '100%', height: '100%', border: 'none' },
                })
              ) : (() => {
                const blockReason = detectFrameBlock(activeUrl, report);
                if (blockReason) {
                  let host = activeUrl;
                  try {
                    host = new URL(activeUrl).hostname;
                  } catch {
                    // keep raw url
                  }
                  return (
                    <div
                      style={{
                        height: '100%',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 12,
                        padding: 24,
                        textAlign: 'center',
                        background: 'var(--bg)',
                        color: 'var(--text)',
                      }}
                    >
                      <div
                        style={{
                          width: 44,
                          height: 44,
                          borderRadius: 12,
                          display: 'grid',
                          placeItems: 'center',
                          background: 'rgba(56, 189, 248, 0.1)',
                          border: '1px solid rgba(56, 189, 248, 0.3)',
                          color: 'var(--accent)',
                        }}
                      >
                        <ShieldCheck size={22} />
                      </div>
                      <div>
                        <div style={{ fontSize: 14, fontWeight: 600 }}>
                          Live iframe blocked by {host}
                        </div>
                        <div
                          style={{
                            marginTop: 6,
                            fontSize: 12,
                            color: 'var(--muted)',
                            maxWidth: 340,
                            lineHeight: 1.5,
                          }}
                        >
                          This site protects itself from clickjacking by forbidding third-party iframe embeds.
                          Use <strong>Header Audit</strong> inside GateLoom, or open it in a normal browser tab.
                        </div>
                        <div style={{ marginTop: 8 }}>
                          <code
                            style={{
                              fontSize: 11,
                              padding: '3px 8px',
                              borderRadius: 6,
                              background: 'var(--panel)',
                              border: '1px solid var(--border-strong)',
                              color: '#7dd3fc',
                            }}
                          >
                            {blockReason}
                          </code>
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center', marginTop: 4 }}>
                        <button
                          type="button"
                          className="btn btn-primary"
                          onClick={() => navigateTo(activeUrl, 'audit')}
                        >
                          <ShieldCheck size={13} /> View Header Audit
                        </button>
                        <a
                          className="btn btn-ghost"
                          href={activeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <ExternalLink size={13} /> Open in new tab
                        </a>
                      </div>
                    </div>
                  );
                }
                return (
                  <iframe
                    key={`${activeUrl}:${frameKey}`}
                    className="br-frame"
                    src={activeUrl}
                    title={`Live view of ${activeUrl}`}
                    sandbox="allow-scripts allow-forms allow-same-origin"
                    referrerPolicy="no-referrer"
                    style={{
                      width: `${100 / zoom}%`,
                      height: `${100 / zoom}%`,
                      transform: `scale(${zoom})`,
                    }}
                  />
                );
              })()
            ) : (
              <div style={{ padding: 24, textAlign: 'center', color: '#64748b', fontSize: 12 }}>
                Enter a URL above to open it live.
              </div>
            )}
          </div>
        </>
      )}

      {surface === 'audit' && report && (
        <>
          <div className="br-summary">
            <div className={gradeCls}>{report.grade}</div>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontSize: 13, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}>
                <span>Score {report.score}/100</span>
                <span className="muted" style={{ fontFamily: 'var(--font-mono)', fontSize: 10.5 }}>
                  HTTP {report.statusCode} · {report.durationMs}ms
                </span>
              </div>
              <div
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: 10.5,
                  color: 'var(--muted)',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
                title={report.finalUrl}
              >
                {report.finalUrl}
              </div>
            </div>
            <button type="button" className="btn" onClick={() => setSurface('live')}>
              Live View
            </button>
          </div>
          <div className="br-checks">
            {report.checks.map((c) => (
              <div key={c.id} className="br-check">
                <div className="br-check-top">
                  <span>{c.label}</span>
                  <span className={`br-status br-status-${c.status}`}>{c.status}</span>
                </div>
                {c.value && <div className="br-check-val">{c.value}</div>}
                <div className="br-check-desc">{c.detail}</div>
                {c.status !== 'pass' && (
                  <div className="br-check-desc" style={{ color: '#cbd5e1' }}>
                    <b>Fix:</b> {c.remediation}
                  </div>
                )}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
