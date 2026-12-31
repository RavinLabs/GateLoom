import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import {
  clearScans,
  fetchHealth,
  fetchScan,
  fetchScans,
  runScan,
  type ScanListItem,
  type ScanRun,
} from './api/api.ts';
import { OverviewPanel } from './components/overview/OverviewPanel.tsx';
import { OverviewEmptyDashboard } from './components/overview/OverviewEmptyDashboard.tsx';
import { AuditPanel } from './components/security/AuditPanel.tsx';
import { BottomDock } from './components/dock/BottomDock.tsx';
const ComposerPanel = lazy(() => import('./components/composer/ComposerPanel.tsx').then((m) => ({ default: m.ComposerPanel })));
const BlastRadiusGraph = lazy(() => import('./components/graph/BlastRadiusGraph.tsx').then((m) => ({ default: m.BlastRadiusGraph })));
import { ChainList } from './components/security/ChainList.tsx';
import { DiffPanel } from './components/security/DiffPanel.tsx';
import { FindingsList } from './components/security/FindingsList.tsx';
import { GlobalTooltip } from './components/ui/GlobalTooltip.tsx';
import { HistoryPanel } from './components/security/HistoryPanel.tsx';
import { TitleBar } from './components/layout/TitleBar.tsx';
import { WelcomeAuthScreen } from './components/auth/WelcomeAuthScreen.tsx';
import { RightSidebar } from './components/sidebar/RightSidebar.tsx';
const McpPanel = lazy(() => import('./components/settings/McpPanel.tsx').then((m) => ({ default: m.McpPanel })));
const SettingsPanel = lazy(() => import('./components/settings/SettingsPanel.tsx').then((m) => ({ default: m.SettingsPanel })));
const AdminPanel = lazy(() => import('./components/admin/AdminPanel.tsx').then((m) => ({ default: m.AdminPanel })));
import { Sidebar, type AppView } from './components/layout/Sidebar.tsx';
import type { RsTab } from './lib/rightSidebarUtils.ts';
import { useLiveEvents } from './hooks/useLiveEvents.ts';
import type { ComposerContextState } from './api/apiTypes.ts';
import { inferModelContextBudget } from './lib/contextStats.ts';
import {
  buildLlmOverride,
  clearSavedSettings,
  loadApiKey,
  loadSettings,
  saveApiKey,
  saveSettings,
  DEFAULT_SETTINGS,
  type GateLoomSettings,
} from './lib/settings.ts';
function clearAuthQueryParam() {
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.has('auth')) {
      url.searchParams.delete('auth');
      window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
    }
  } catch {
    // ignore history errors
  }
}

const VALID_APP_VIEWS = new Set<AppView>([
  'overview',
  'composer',
  'findings',
  'graph',
  'diff',
  'audit',
  'history',
  'integrations',
  'settings',
  'admin',
]);

function readViewFromUrl(): AppView | null {
  try {
    if (typeof window === 'undefined' || !/^https?:$/.test(window.location.protocol)) return null;
    const m = window.location.pathname.match(/^\/app\/([a-z]+)\/?$/i);
    if (!m) return null;
    const candidate = m[1].toLowerCase() as AppView;
    return VALID_APP_VIEWS.has(candidate) ? candidate : null;
  } catch {
    return null;
  }
}

function writeViewToUrl(view: AppView): void {
  try {
    if (typeof window === 'undefined' || !/^https?:$/.test(window.location.protocol)) return;
    if (!window.location.pathname.startsWith('/app')) return;
    const nextPath = `/app/${view}`;
    if (window.location.pathname !== nextPath) {
      window.history.replaceState(null, '', `${nextPath}${window.location.search}${window.location.hash}`);
    }
  } catch {
    // ignore history errors
  }
}

export default function App() {
  const [health, setHealth] = useState<{
    ok: boolean;
    llmMode: string;
    llmModel?: string;
    llmContextWindowTokens?: number;
    llmContextWindowSource?: 'server-configured' | 'not-reported';
    version?: string;
  } | null>(null);
  const [history, setHistory] = useState<ScanListItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [scanningRepo, setScanningRepo] = useState<string | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [run, setRun] = useState<ScanRun | null>(null);
  const [view, setView] = useState<AppView>(() => readViewFromUrl() ?? 'overview');
  useEffect(() => {
    writeViewToUrl(view);
  }, [view]);
  useEffect(() => {
    const onPopState = () => {
      const next = readViewFromUrl();
      if (next) setView(next);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);
  const [selectedFindingId, setSelectedFindingId] = useState<string | null>(null);
  const [rightOpen, setRightOpen] = useState(true);
  const [rightWidth, setRightWidth] = useState<number>(() => {
    const saved = Number(localStorage.getItem('gateloom-rs-width'));
    return Number.isFinite(saved) && saved >= 260 && saved <= 720 ? saved : 360;
  });
  const [resizing, setResizing] = useState(false);
  const [previewPath, setPreviewPath] = useState<string | null>(null);
  const [requestedRsTab, setRequestedRsTab] = useState<RsTab | null>(null);
  const [composerTraceMsgs, setComposerTraceMsgs] = useState<Array<import('./components/composer/ComposerMessage.tsx').ComposerMsg>>([]);
  const [composerContext, setComposerContext] = useState<ComposerContextState | null>(null);
  const [sessionSyncTick, setSessionSyncTick] = useState(0);
  const [settings, setSettings] = useState<GateLoomSettings>(() => loadSettings());
  const [llmKey, setLlmKey] = useState<string>(() => loadApiKey());
  const isDesktop = Boolean((window as { gateloomDesktop?: { isDesktop?: boolean } }).gateloomDesktop?.isDesktop);
  const [authConfig, setAuthConfig] = useState<{ oauthConfigured: boolean; emailOtpConfigured?: boolean; authRequired: boolean } | null>(null);
  const [authUser, setAuthUser] = useState<{ id: string; login: string; role: string } | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [workMode, setWorkMode] = useState<'github' | 'local'>(() => {
    try {
      const saved = localStorage.getItem('gateloom-work-mode');
      if (saved === 'github' || saved === 'local') return saved;
    } catch {
      // ignore
    }
    return isDesktop ? 'local' : 'github';
  });
  const canUseGitHub = Boolean(authUser);
  const effectiveWorkMode: 'github' | 'local' = isDesktop ? (canUseGitHub ? workMode : 'local') : 'github';
  const handleWorkModeChange = useCallback((next: 'github' | 'local') => {
    setWorkMode(next);
    try {
      localStorage.setItem('gateloom-work-mode', next);
    } catch {
      // ignore
    }
  }, []);
  const [launchMode, setLaunchMode] = useState<string | null>(() => {
    try {
      return localStorage.getItem('gateloom-launch-mode');
    } catch {
      return null;
    }
  });
  const [loginPromptOpen, setLoginPromptOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('auth') === 'login',
  );
  const refreshHistory = useCallback(() => {
    fetchScans().then(setHistory).catch(() => { });
  }, []);

  const isAuthBlocked = !isDesktop && Boolean(authConfig?.authRequired && !authUser);
  const canFetchProtected = authChecked && (isDesktop || !authConfig?.authRequired || Boolean(authUser));

  // Real-time SSE sync — updates history, Overview & active scan live with zero refresh
  useLiveEvents({
    enabled: canFetchProtected,
    onScanSaved: (item) => {
      setHistory((prev) => [item, ...prev.filter((s) => s.id !== item.id)]);
      setRun((prev) => {
        if (!prev) {
          fetchScan(item.id).then(setRun).catch(() => { });
        }
        return prev;
      });
    },
    onScanDeleted: (id) => {
      setHistory((prev) => prev.filter((s) => s.id !== id));
      setRun((prev) => (prev?.id === id ? null : prev));
    },
    onScansCleared: () => {
      setHistory([]);
      setRun(null);
    },
    onComposerSessionsChanged: () => {
      setSessionSyncTick((n) => n + 1);
    },
  });
  useEffect(() => {
    fetchHealth().then(setHealth).catch(() => { });
    const desktopBridge = window.gateloomDesktop as unknown as {
      getSecureToken?: () => Promise<string | null>;
      setSecureToken?: (t: string) => Promise<boolean>;
      onAuthCallback?: (cb: (code: string) => void) => () => void;
    } | undefined;
    const initAuth = async () => {
      if (isDesktop) {
        try {
          const keychainToken = await desktopBridge?.getSecureToken?.();
          const persisted = keychainToken || localStorage.getItem('gateloom-session-token');
          if (persisted && !sessionStorage.getItem('gateloom-session-token')) {
            sessionStorage.setItem('gateloom-session-token', persisted);
          }
        } catch {
          // ignore storage errors
        }
      }
      const meHeaders: Record<string, string> = {};
      try {
        const t = sessionStorage.getItem('gateloom-session-token');
        if (t) meHeaders.Authorization = `Bearer ${t}`;
      } catch {
        // ignore storage errors
      }
      const [cfg, me] = await Promise.all([
        fetch('/api/auth/config').then((r) => (r.ok ? r.json() : null)).catch(() => null) as Promise<{ oauthConfigured: boolean; emailOtpConfigured?: boolean; authRequired: boolean } | null>,
        fetch('/api/auth/me', { credentials: 'include', headers: meHeaders }).then((r) => (r.ok ? r.json() : null)).catch(() => null) as Promise<{ authenticated?: boolean; user?: { id: string; login: string; role: string } | null } | null>,
      ]);
      if (cfg) setAuthConfig(cfg);
      if (me?.authenticated && me.user) {
        setAuthUser(me.user);
        setLoginPromptOpen(false);
        clearAuthQueryParam();
      }
      setAuthChecked(true);
    };
    void initAuth();
    const unsubAuth = desktopBridge?.onAuthCallback?.((code) => {
      const base = localStorage.getItem('gateloom-cloud-url') || window.location.origin;
      fetch(`${base}/api/auth/exchange`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
      })
        .then((r) => r.json())
        .then((data: { ok?: boolean; token?: string; user?: { id: string; login: string; role: string } }) => {
          if (data.ok && data.token && data.user) {
            localStorage.setItem('gateloom-launch-mode', 'cloud');
            sessionStorage.setItem('gateloom-session-token', data.token);
            void desktopBridge?.setSecureToken?.(data.token).then((saved) => {
              if (!saved) localStorage.setItem('gateloom-session-token', data.token!);
            });
            setLaunchMode('cloud');
            setAuthUser(data.user);
            setLoginPromptOpen(false);
          }
        })
        .catch(() => { });
    });
    return () => {
      unsubAuth?.();
    };
  }, []);
  useEffect(() => {
    if (!canFetchProtected) return;
    fetchScans()
      .then((list) => {
        setHistory(list);
        if (list.length > 0) {
          fetchScan(list[0].id)
            .then((latest) => {
              setRun((prev) => prev ?? latest);
            })
            .catch(() => { });
        }
      })
      .catch(() => { });
  }, [canFetchProtected]);
  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme;
  }, [settings.theme]);
  async function execute(payload: Parameters<typeof runScan>[0]) {
    setLoading(true);
    setError(null);
    try {
      const result = await runScan({
        ...payload,
        llm: buildLlmOverride(settings, llmKey, 'medium', {
          model: health?.llmModel,
          contextWindowTokens: health?.llmContextWindowTokens,
        }),
      });
      setRun(result);
      setSelectedFindingId(null);
      setView('overview');
      refreshHistory();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Scan failed');
    } finally {
      setLoading(false);
    }
  }
  async function openHistoryRun(id: string, stayInView = false) {
    setLoading(true);
    setError(null);
    try {
      const result = await fetchScan(id);
      setRun(result);
      setSelectedFindingId(null);
      if (!stayInView) setView('overview');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load scan');
    } finally {
      setLoading(false);
    }
  }
  function handleSaveSettings(next: GateLoomSettings, key: string) {
    setSettings(next);
    saveSettings(next);
    saveApiKey(key);
    setLlmKey(key.trim());
  }
  async function handleClearHistory(): Promise<number> {
    const removed = await clearScans();
    setHistory([]);
    setRun(null);
    return removed;
  }
  function handleResetAll() {
    clearSavedSettings();
    setSettings({ ...DEFAULT_SETTINGS });
    setLlmKey('');
  }
  function jumpToFinding(findingId: string) {
    setSelectedFindingId(findingId);
    setView('findings');
  }
  function handleRightWidthChange(next: number) {
    const clamped = Math.max(260, Math.min(720, Math.round(next)));
    setRightWidth(clamped);
    try {
      localStorage.setItem('gateloom-rs-width', String(clamped));
    } catch {
      // ignore storage errors
    }
  }
  if (!isDesktop && !authChecked) {
    return (
      <>
        <TitleBar />
        <div className="welcome-backdrop welcome-split-backdrop" role="status" aria-label="Loading GateLoom" />
      </>
    );
  }
  if (isAuthBlocked) {
    return (
      <>
        <TitleBar />
        <WelcomeAuthScreen
          mode="web-login"
          oauthConfigured={authConfig === null ? true : Boolean(authConfig.oauthConfigured)}
          emailOtpConfigured={Boolean(authConfig?.emailOtpConfigured)}
          onSignIn={(serverUrl) => {
            window.location.href = `${serverUrl}/api/auth/github/start?client=web`;
          }}
          onAuthSuccess={(user, token) => {
            if (token) {
              try {
                sessionStorage.setItem('gateloom-session-token', token);
              } catch {
                // ignore storage errors
              }
            }
            setAuthUser(user);
            setLoginPromptOpen(false);
            clearAuthQueryParam();
          }}
        />
      </>
    );
  }
  return (
    <>
      <TitleBar />
      <div
        className={`layout ${rightOpen ? 'layout-right-open' : ''} ${resizing ? 'layout-resizing' : ''}`}
        style={rightOpen ? ({ '--rs-width': `${rightWidth}px` } as React.CSSProperties) : undefined}
      >
      <Sidebar
        view={view}
        onNavigate={setView}
        llmMode={health?.llmMode}
        version={health?.version}
        userRole={authUser?.role}
        hasRun={run !== null}
        profileName={settings.profileName}
        rightOpen={rightOpen}
        onToggleRight={() => setRightOpen((v) => !v)}
        isDesktop={isDesktop}
        canUseGitHub={canUseGitHub}
        workMode={effectiveWorkMode}
        onWorkModeChange={handleWorkModeChange}
      />
      <div className={`center-col ${view === 'composer' ? 'center-col-composer' : ''} ${view === 'graph' ? 'center-col-full' : ''}`}>
        <main className={`main ${view === 'composer' ? 'main-composer' : ''} ${view === 'graph' ? 'main-full' : ''}`}>
          {/* Keep-alive views: stay mounted when switching pages so in-flight prompts,
              scans, unsaved settings, filters, and graph state never reset or interrupt. */}
          <Suspense fallback={<div className="empty-state"><p className="muted">Loading view…</p></div>}>
          <div style={{ display: view === 'composer' ? 'contents' : 'none' }}>
            <ComposerPanel
              initialWorkspace={settings.defaultWorkspace}
              run={run}
              history={history}
              settings={settings}
              llmKey={llmKey}
              serverModel={health?.llmModel}
              serverContextWindowTokens={health?.llmContextWindowTokens}
              serverContextWindowSource={health?.llmContextWindowSource}
              onSelectModel={(model) => handleSaveSettings({ ...settings, model }, llmKey)}
              onRunLoaded={(r) => {
                setRun(r);
                setSelectedFindingId(null);
                refreshHistory();
              }}
              onOpenScan={(scanId) => {
                void openHistoryRun(scanId, true);
              }}
              onRefreshHistory={refreshHistory}
              onScanFiles={(files, sessionId) => runScan({
                files,
                sessionId,
                llm: buildLlmOverride(settings, llmKey, 'medium', {
                  model: health?.llmModel,
                  contextWindowTokens: health?.llmContextWindowTokens,
                }),
              })}
              onOpenContext={() => {
                setRightOpen(true);
                setRequestedRsTab('context');
              }}
              onContextUpdate={setComposerContext}
              onTraceMessages={setComposerTraceMsgs}
              sessionSyncTick={sessionSyncTick}
            />
          </div>
          <div style={{ display: view === 'integrations' ? undefined : 'none' }}>
            <McpPanel />
          </div>
          <div style={{ display: view === 'settings' ? undefined : 'none' }}>
            <SettingsPanel
              initial={settings}
              initialApiKey={llmKey}
              onSave={handleSaveSettings}
              onClearHistory={handleClearHistory}
              onResetAll={handleResetAll}
            />
          </div>
          <div style={{ display: view === 'history' ? undefined : 'none' }}>
            <HistoryPanel scans={history} loading={loading} onSelect={openHistoryRun} onRefresh={refreshHistory} />
          </div>
          {view === 'admin' && authUser?.role === 'super_admin' && (
            <AdminPanel currentUserId={authUser.id} />
          )}
          {view === 'overview' && !run && !loading && !(authConfig?.authRequired && !authUser) && (
            <OverviewEmptyDashboard
              onNavigate={setView}
              scanningRepo={scanningRepo}
              scanError={scanError}
              onScanRepo={async (repoUrl) => {
                setScanError(null);
                setScanningRepo(repoUrl);
                try {
                  const r = await runScan({
                    repoUrl,
                    llm: buildLlmOverride(settings, llmKey, 'medium', {
                      model: health?.llmModel,
                      contextWindowTokens: health?.llmContextWindowTokens,
                    }),
                  });
                  setRun(r);
                  setSelectedFindingId(null);
                  refreshHistory();
                } catch (err) {
                  setScanError(err instanceof Error ? err.message : 'Scan failed.');
                } finally {
                  setScanningRepo(null);
                }
              }}
            />
          )}
          {view !== 'history' && view !== 'integrations' && view !== 'settings' && view !== 'composer' && view !== 'admin' && !run && !loading && (view !== 'overview' || Boolean(authConfig?.authRequired && !authUser)) && (
            <section className="empty-state">
              {authConfig?.authRequired && !authUser ? (
                <>
                  <h2>Sign in to view your scans</h2>
                  <p>This server has SaaS auth enabled. Sign in with GitHub to load and save your tenant-isolated scan history.</p>
                  <div className="downloads" style={{ justifyContent: 'center', marginTop: 12 }}>
                    <button className="btn btn-primary" onClick={() => setLoginPromptOpen(true)}>Sign in with GitHub</button>
                    <button className="btn" onClick={() => setView('composer')}>Open Composer</button>
                  </div>
                </>
              ) : (
                <>
                  <h2>No scan yet</h2>
                  <p>Use the Composer to scan a GitHub repo or local workspace in natural language — the agents do the rest.</p>
                  <div className="downloads" style={{ justifyContent: 'center', marginTop: 12 }}>
                    <button className="btn btn-primary" onClick={() => setView('composer')}>Open Composer</button>
                    <button className="btn" onClick={() => setView('settings')}>Settings</button>
                  </div>
                </>
              )}
            </section>
          )}
          {run && (
            <>
              <div style={{ display: view === 'overview' ? undefined : 'none' }}>
                <OverviewPanel
                  run={run}
                  history={history}
                  onNavigate={setView}
                  onPreviewFile={(filePath) => {
                    setPreviewPath(filePath);
                    setRightOpen(true);
                  }}
                  onOpenScan={(scanId) => {
                    void openHistoryRun(scanId, false);
                  }}
                  scanningRepo={scanningRepo}
                  scanError={scanError}
                  onScanRepo={async (repoUrl) => {
                    setScanError(null);
                    setScanningRepo(repoUrl);
                    try {
                      const created = await runScan({ repoUrl });
                      setRun(created);
                      setSelectedFindingId(null);
                      refreshHistory();
                    } catch (err) {
                      setScanError(err instanceof Error ? err.message : 'Scan failed.');
                    } finally {
                      setScanningRepo(null);
                    }
                  }}
                />
              </div>
              <div style={{ display: view === 'findings' ? undefined : 'none' }}>
                <FindingsList
                  run={run}
                  selectedId={selectedFindingId}
                  onSelect={(id) => {
                    setSelectedFindingId(id);
                    const f = id ? run.findings.find((x) => x.id === id) : undefined;
                    if (f) {
                      setPreviewPath(f.filePath);
                      setRightOpen(true);
                    }
                  }}
                  onPreviewFile={(filePath) => {
                    setPreviewPath(filePath);
                    setRightOpen(true);
                  }}
                  onNavigate={setView}
                />
              </div>
              <div className="graph-page-wrap" style={{ display: view === 'graph' ? undefined : 'none' }}>
                <section className="card graph-page-card">
                  <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, marginBottom: 10, flexShrink: 0 }}>
                    <h2 style={{ margin: 0 }}>Blast-Radius Graph</h2>
                    <span className="muted" style={{ fontSize: 11.5 }}>
                      {run.sourceRef}
                    </span>
                  </div>
                  <BlastRadiusGraph
                    nodes={run.graph.nodes}
                    edges={run.graph.edges}
                    run={run}
                    active={view === 'graph'}
                    onFindingClick={jumpToFinding}
                    onPreviewFile={(filePath) => {
                      setPreviewPath(filePath);
                      setRightOpen(true);
                    }}
                  />
                </section>
              </div>
              <div style={{ display: view === 'diff' ? undefined : 'none' }}>
                <DiffPanel
                  run={run}
                  onNavigate={setView}
                  onPreviewFile={(filePath) => {
                    setPreviewPath(filePath);
                    setRightOpen(true);
                  }}
                />
              </div>
              <div style={{ display: view === 'audit' ? undefined : 'none' }}>
                <AuditPanel run={run} />
              </div>
            </>
          )}
          </Suspense>
        </main>
        <BottomDock
          run={run}
          composerMessages={composerTraceMsgs}
          llmOverride={buildLlmOverride(settings, llmKey, 'medium', {
            model: health?.llmModel,
            contextWindowTokens: health?.llmContextWindowTokens,
          })}
          onRunLoaded={(r) => {
            setRun(r);
            setSelectedFindingId(null);
            refreshHistory();
          }}
          onRefreshHistory={refreshHistory}
        />
      </div>
      <RightSidebar
        run={run}
        history={history}
        open={rightOpen}
        width={rightWidth}
        userId={authUser?.id}
        onWidthChange={handleRightWidthChange}
        onResizingChange={setResizing}
        onClose={() => setRightOpen(false)}
        previewPath={previewPath}
        requestedTab={requestedRsTab}
        onRequestedTabHandled={() => setRequestedRsTab(null)}
        composerContext={composerContext ?? {
          sessionId: '',
          model: health?.llmModel ?? settings.model,
          messageCount: 0,
          messageChars: 0,
          modelContextWindowTokens: health?.llmContextWindowTokens ?? inferModelContextBudget(health?.llmModel ?? settings.model),
          modelContextWindowSource: health?.llmContextWindowSource === 'server-configured'
            ? 'server setting'
            : health?.llmModel || settings.model
              ? 'model catalog'
              : 'fallback',
          snapshots: [],
        }}
        onSelectFile={setPreviewPath}
        onOpenScan={(scanId) => {
          void openHistoryRun(scanId, false);
        }}
        onRefreshHistory={refreshHistory}
        onOpenView={setView}
        onOpenPanel={() => setRightOpen(true)}
      />
      <GlobalTooltip />
      {isDesktop && !launchMode && !authUser && (
        <WelcomeAuthScreen
          mode="electron-welcome"
          oauthConfigured={authConfig === null ? true : Boolean(authConfig.oauthConfigured)}
          onContinueOffline={() => {
            localStorage.setItem('gateloom-launch-mode', 'offline');
            setLaunchMode('offline');
          }}
          onSignIn={(serverUrl) => {
            const url = `${serverUrl}/api/auth/github/start?client=electron`;
            const api = (window as { gateloomDesktop?: { openExternal?: (u: string) => void } }).gateloomDesktop;
            if (api?.openExternal) api.openExternal(url);
            else window.location.href = url;
          }}
        />
      )}
      {!isDesktop && authChecked && (authConfig?.authRequired ? !authUser : loginPromptOpen) && (
        <WelcomeAuthScreen
          mode="web-login"
          oauthConfigured={authConfig === null ? true : Boolean(authConfig.oauthConfigured)}
          emailOtpConfigured={Boolean(authConfig?.emailOtpConfigured)}
          onSignIn={(serverUrl) => {
            window.location.href = `${serverUrl}/api/auth/github/start?client=web`;
          }}
          onAuthSuccess={(user, token) => {
            if (token) {
              try {
                sessionStorage.setItem('gateloom-session-token', token);
              } catch {
                // ignore storage errors
              }
            }
            setAuthUser(user);
            setLoginPromptOpen(false);
            clearAuthQueryParam();
            refreshHistory();
          }}
          onClose={authConfig?.authRequired ? undefined : () => setLoginPromptOpen(false)}
        />
      )}
    </div>
    </>
  );
}
