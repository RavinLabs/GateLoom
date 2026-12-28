import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowUp,
  CheckCircle2,
  Download,
  FileCode2,
  FolderOpen,
  GitBranch,
  History,
  Link2,
  Loader2,
  Search,
  ShieldAlert,
  Sparkles,
  TerminalSquare,
  Trash2,
} from 'lucide-react';
import {
  fetchGhStatus,
  listGitHubRepos,
  postComposer,
  type GitHubRepoSummary,
  type ScanListItem,
  type ScanRun,
} from '../api.ts';
import type { LlmOverride } from '../settings.ts';
import './composer.css';

type WorkspaceKind = 'none' | 'github' | 'mine' | 'local';

interface Msg {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  time: string;
  intent?: string;
  via?: string;
  scan?: ScanRun;
  downloadUrl?: string;
  error?: boolean;
}

interface ComposerPanelProps {
  run: ScanRun | null;
  history: ScanListItem[];
  llmOverride?: LlmOverride;
  onRunLoaded: (run: ScanRun) => void;
  onOpenScan: (id: string) => void;
  onRefreshHistory: () => void;
}

interface SlashCmd {
  cmd: string;
  desc: string;
  template: string;
  autoSend?: boolean;
}

const SLASH_COMMANDS: SlashCmd[] = [
  { cmd: '/scan', desc: 'Scan a GitHub URL, local path, or selected workspace', template: 'scan ' },
  { cmd: '/find', desc: 'Summarize findings & chains from the latest scan', template: 'what did you find?', autoSend: true },
  { cmd: '/explain', desc: 'Explain a cross-file chain or rule ID (e.g. CF-001)', template: 'explain CF-001' },
  { cmd: '/diff', desc: 'Prepare verified unified git diff download', template: 'export diff', autoSend: true },
  { cmd: '/audit', desc: 'Prepare SHA-256 hash-chained audit receipt', template: 'export audit', autoSend: true },
  { cmd: '/history', desc: 'List recent scan runs stored on this server', template: 'history', autoSend: true },
  { cmd: '/doctor', desc: 'Check Node runtime, LLM mode, and GitHub CLI', template: 'doctor', autoSend: true },
  { cmd: '/help', desc: 'Show supported natural-language commands', template: 'help', autoSend: true },
];

const STARTER_CARDS = [
  {
    icon: GitBranch,
    title: 'Scan workspace',
    desc: 'Run deterministic YAML/Dockerfile scan on your target',
    prompt: 'scan my workspace',
  },
  {
    icon: Link2,
    title: 'Explain CF-001',
    desc: 'See how a CI secret chains into an image layer',
    prompt: 'explain CF-001',
  },
  {
    icon: ShieldAlert,
    title: 'What did you find?',
    desc: 'Summarize open findings, chains & audit state',
    prompt: 'what did you find?',
  },
  {
    icon: Download,
    title: 'Export verified diff',
    desc: 'Download the re-verified unified patch file',
    prompt: 'export diff',
  },
  {
    icon: History,
    title: 'Scan history',
    desc: 'Browse previous scans & finding counts',
    prompt: 'history',
  },
  {
    icon: Activity,
    title: 'System doctor',
    desc: 'Check runtime, provider mode & GitHub CLI status',
    prompt: 'doctor',
  },
];

function nowTime(): string {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function normalizePrompt(raw: string): string {
  const t = raw.trim();
  if (!t.startsWith('/')) return t;
  const [head, ...rest] = t.split(/\s+/);
  const tail = rest.join(' ').trim();
  switch (head.toLowerCase()) {
    case '/scan':
      return tail ? `scan ${tail}` : 'scan my workspace';
    case '/find':
      return 'what did you find?';
    case '/explain':
      return tail ? `explain ${tail}` : 'explain CF-001';
    case '/diff':
      return tail ? `export diff ${tail}` : 'export diff';
    case '/audit':
      return tail ? `export audit ${tail}` : 'export audit';
    case '/history':
      return 'history';
    case '/doctor':
      return 'doctor';
    case '/help':
      return 'help';
    default:
      return t.slice(1);
  }
}

export function ComposerPanel({ run, history, llmOverride, onRunLoaded, onOpenScan, onRefreshHistory }: ComposerPanelProps) {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [activeStep, setActiveStep] = useState<string>('');
  const [log, setLog] = useState<Array<{ text: string; cls?: 'cmd' | 'ok' | 'err' }>>([
    { text: 'gateloom agent session ready' },
    { text: 'deterministic verifier + tools linked' },
  ]);
  const [wsKind, setWsKind] = useState<WorkspaceKind>('none');
  const [wsValue, setWsValue] = useState('');
  const [ghRepos, setGhRepos] = useState<GitHubRepoSummary[]>([]);
  const [ghInfo, setGhInfo] = useState<string>('checking gh…');
  const endRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, busy]);

  useEffect(() => {
    fetchGhStatus()
      .then((s) => setGhInfo(s.available ? s.detail : 'gh CLI unavailable — token connect in My GitHub'))
      .catch(() => setGhInfo('gh status unavailable'));
    const token = sessionStorage.getItem('gateloom-github-token') ?? '';
    if (token) {
      listGitHubRepos(token)
        .then(setGhRepos)
        .catch(() => setGhRepos([]));
    }
  }, []);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [input]);

  const slashMatches = useMemo(() => {
    if (!input.startsWith('/') || input.includes(' ')) return [];
    const needle = input.toLowerCase();
    return SLASH_COMMANDS.filter((c) => c.cmd.startsWith(needle));
  }, [input]);

  function appendLog(text: string, cls?: 'cmd' | 'ok' | 'err') {
    setLog((prev) => [...prev.slice(-60), { text, cls }]);
  }

  function workspaceTarget(): string | null {
    if (wsKind === 'github' && wsValue.trim()) return wsValue.trim();
    if (wsKind === 'mine' && wsValue) return `https://github.com/${wsValue}`;
    if (wsKind === 'local' && wsValue.trim()) return wsValue.trim();
    return null;
  }

  function workspaceLabel(): string {
    const target = workspaceTarget();
    if (!target) return 'No workspace attached';
    return target.replace(/^https:\/\/github\.com\//, '');
  }

  async function send(raw?: string) {
    const display = (raw ?? input).trim();
    if (!display || busy) return;
    setInput('');
    setMessages((m) => [...m, { id: `${Date.now()}-u`, role: 'user', text: display, time: nowTime() }]);
    appendLog(`> ${display}`, 'cmd');

    let effective = normalizePrompt(display);
    const hasTarget = /https:\/\/github\.com\/|(?:[A-Za-z]:\\)|(?:\/[\w.\-]+)+/.test(effective);
    const target = workspaceTarget();
    if (!hasTarget && target && /\b(scan|check|run|analyze|analyse|inspect)\b/i.test(effective)) {
      effective = `${effective} ${target}`;
      appendLog(`attached workspace: ${target}`);
    }

    setBusy(true);
    setActiveStep('Classifying intent & dispatching tools…');
    try {
      const token = sessionStorage.getItem('gateloom-github-token') ?? undefined;
      const res = await postComposer(effective, { githubToken: token, llm: llmOverride });
      setMessages((m) => [
        ...m,
        {
          id: `${Date.now()}-a`,
          role: 'assistant',
          text: res.reply,
          time: nowTime(),
          intent: res.intent.kind,
          via: res.intent.via,
          scan: res.scan,
          downloadUrl: res.downloadUrl,
        },
      ]);
      appendLog(`intent=${res.intent.kind} via=${res.intent.via ?? 'rules'}`, 'ok');
      if (res.scan) {
        appendLog(
          `scan ${res.scan.id} complete · ${res.scan.summary.totalFindings} finding(s) · ${res.scan.summary.fixedVerified} verified`,
          'ok'
        );
        onRunLoaded(res.scan);
      }
      if (res.downloadUrl) appendLog(`artifact ready: ${res.downloadUrl}`, 'ok');
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Composer request failed';
      setMessages((m) => [
        ...m,
        { id: `${Date.now()}-e`, role: 'assistant', text: msg, time: nowTime(), error: true },
      ]);
      appendLog(`error: ${msg}`, 'err');
    } finally {
      setBusy(false);
      setActiveStep('');
      onRefreshHistory();
    }
  }

  const files = run?.files ?? [];

  return (
    <div className="composer-shell">
      {/* Main Agentic Workspace */}
      <section className="composer-stage">
        <div className="composer-header">
          <div className="composer-header-left">
            <img src="/logo.svg" alt="" width={20} height={20} className="composer-mini-logo" />
            <span className="composer-title">Composer</span>
            <span className="composer-badge">Agentic</span>
          </div>
          <div className="composer-header-right">
            {run && (
              <span className="composer-run-chip" title={`Active scan ${run.id}`}>
                <CheckCircle2 size={12} /> {run.id} · {run.summary.crossFileChains} chain(s)
              </span>
            )}
            {messages.length > 0 && (
              <button className="composer-icon-btn" onClick={() => setMessages([])} title="Clear session" aria-label="Clear session">
                <Trash2 size={14} />
              </button>
            )}
          </div>
        </div>

        {/* Scrollable Transcript or Welcome State */}
        <div className="composer-feed">
          {messages.length === 0 ? (
            <div className="composer-empty">
              <img src="/logo.svg" alt="Gateloom" width={48} height={48} className="composer-empty-logo" />
              <h2>What should GateLoom inspect?</h2>
              <p>
                Ask in plain language or type <code>/</code> for commands. Every action executes against the deterministic scanner, cross-file graph, and audit verifier.
              </p>
              <div className="composer-starter-grid">
                {STARTER_CARDS.map((card) => {
                  const Icon = card.icon;
                  return (
                    <button
                      key={card.title}
                      className="composer-starter"
                      onClick={() => void send(card.prompt)}
                      disabled={busy}
                    >
                      <span className="composer-starter-icon"><Icon size={15} /></span>
                      <span className="composer-starter-text">
                        <strong>{card.title}</strong>
                        <span>{card.desc}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="composer-messages">
              {messages.map((m) =>
                m.role === 'user' ? (
                  <div key={m.id} className="cm-user">
                    <span className="cm-prompt-glyph" aria-hidden="true">&gt;</span>
                    <div className="cm-user-body">
                      <div className="cm-user-text">{m.text}</div>
                      <span className="cm-time">{m.time}</span>
                    </div>
                  </div>
                ) : (
                  <div key={m.id} className={`cm-agent ${m.error ? 'cm-agent-error' : ''}`}>
                    <div className="cm-agent-head">
                      <span className="cm-agent-id">
                        <Sparkles size={12} />
                        <strong>{m.error ? 'Error' : 'GateLoom'}</strong>
                      </span>
                      {m.intent && <span className="cm-pill">{m.intent}</span>}
                      {m.via && <span className="cm-pill cm-pill-dim">{m.via}</span>}
                      <span className="cm-time">{m.time}</span>
                    </div>
                    <pre className="cm-agent-body">{m.text}</pre>

                    {m.scan && (
                      <div className="cm-scan-card">
                        <div className="cm-scan-metrics">
                          <span className="cm-metric"><b>{m.scan.summary.totalFiles}</b> files</span>
                          <span className="cm-metric cm-metric-red"><b>{m.scan.summary.crossFileChains}</b> chains</span>
                          <span className="cm-metric cm-metric-green"><b>{m.scan.summary.fixedVerified}</b> fixed</span>
                          <span className="cm-metric cm-metric-amber"><b>{m.scan.summary.manualReview}</b> review</span>
                          <span className={`cm-metric ${m.scan.auditChainValid ? 'cm-metric-green' : 'cm-metric-red'}`}>
                            audit {m.scan.auditChainValid ? 'VALID' : 'BROKEN'}
                          </span>
                        </div>
                        <div className="cm-scan-actions">
                          <a className="cm-action-btn" href={`/api/scans/${m.scan.id}/diff`} download>
                            <Download size={12} /> git diff
                          </a>
                          <a className="cm-action-btn" href={`/api/scans/${m.scan.id}/audit`} download>
                            <Download size={12} /> audit.json
                          </a>
                        </div>
                      </div>
                    )}

                    {m.downloadUrl && !m.scan && (
                      <div className="cm-scan-actions" style={{ marginTop: 8 }}>
                        <a className="cm-action-btn" href={m.downloadUrl} download>
                          <Download size={12} /> Download artifact
                        </a>
                      </div>
                    )}
                  </div>
                )
              )}

              {busy && (
                <div className="cm-agent cm-agent-busy">
                  <Loader2 size={14} className="cm-spin" />
                  <span>{activeStep || 'Running agents & deterministic verifier…'}</span>
                </div>
              )}
              <div ref={endRef} />
            </div>
          )}
        </div>

        {/* Docked Prompt Composer */}
        <div className="composer-dock-wrap">
          {slashMatches.length > 0 && (
            <div className="composer-slash-menu" role="listbox" aria-label="Slash commands">
              {slashMatches.map((c) => (
                <button
                  key={c.cmd}
                  type="button"
                  className="composer-slash-item"
                  onClick={() => {
                    if (c.autoSend) {
                      void send(c.template);
                    } else {
                      setInput(c.template);
                      textareaRef.current?.focus();
                    }
                  }}
                >
                  <code>{c.cmd}</code>
                  <span>{c.desc}</span>
                </button>
              ))}
            </div>
          )}

          <form
            className="composer-dock"
            onSubmit={(e) => {
              e.preventDefault();
              void send();
            }}
          >
            <textarea
              ref={textareaRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void send();
                }
              }}
              placeholder='Ask GateLoom or type "/" for commands… (Enter to run, Shift+Enter for newline)'
              aria-label="Composer prompt"
              rows={1}
            />
            <div className="composer-dock-bar">
              <div className="composer-dock-meta">
                <span className="composer-ctx-pill" title="Active workspace context">
                  {wsKind === 'local' ? <FolderOpen size={12} /> : <Search size={12} />}
                  {workspaceLabel()}
                </span>
                <span className="composer-hint">
                  <code>/scan</code> <code>/explain</code> <code>/diff</code> <code>/doctor</code>
                </span>
              </div>
              <button
                className="composer-send-btn"
                type="submit"
                disabled={busy || !input.trim()}
                aria-label="Run prompt"
                title="Run (Enter)"
              >
                {busy ? <Loader2 size={15} className="cm-spin" /> : <ArrowUp size={16} />}
              </button>
            </div>
          </form>
        </div>
      </section>

      {/* Right Context Rail */}
      <aside className="composer-rail">
        <div className="rail-card">
          <h3>{wsKind === 'local' ? <FolderOpen size={13} /> : <GitBranch size={13} />} Workspace</h3>
          <select value={wsKind} onChange={(e) => setWsKind(e.target.value as WorkspaceKind)} aria-label="Workspace source">
            <option value="none">None (type target inline)</option>
            <option value="github">GitHub repository URL</option>
            <option value="mine">My GitHub (connected)</option>
            <option value="local">Local folder path</option>
          </select>
          {wsKind === 'github' && (
            <input
              type="url"
              value={wsValue}
              onChange={(e) => setWsValue(e.target.value)}
              placeholder="https://github.com/owner/repo"
            />
          )}
          {wsKind === 'mine' && (
            <select value={wsValue} onChange={(e) => setWsValue(e.target.value)} aria-label="Connected repo">
              <option value="">{ghRepos.length ? 'Select repository…' : 'Connect in My GitHub first'}</option>
              {ghRepos.map((r) => (
                <option key={r.fullName} value={r.fullName}>
                  {r.fullName}{r.private ? ' (private)' : ''}
                </option>
              ))}
            </select>
          )}
          {wsKind === 'local' && (
            <input
              type="text"
              value={wsValue}
              onChange={(e) => setWsValue(e.target.value)}
              placeholder="/home/you/project"
            />
          )}
          <p className="rail-note">{ghInfo}</p>
        </div>

        <div className="rail-card">
          <h3><FileCode2 size={13} /> Scanned Files</h3>
          {files.length === 0 ? (
            <p className="rail-note">No scan loaded yet.</p>
          ) : (
            <div className="rail-files">
              {files.map((f) => {
                const count = run ? run.findings.filter((x) => x.filePath === f.path).length : 0;
                return (
                  <div key={f.path} className="rail-file-row">
                    <code>{f.path}</code>
                    <span className="rail-count">{count}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="rail-card">
          <h3><History size={13} /> Recent Scans</h3>
          {history.length === 0 ? (
            <p className="rail-note">No stored scans.</p>
          ) : (
            <div className="rail-history">
              {history.slice(0, 5).map((s) => (
                <button key={s.id} className="rail-hist-btn" onClick={() => onOpenScan(s.id)}>
                  <code>{s.sourceRef}</code>
                  <span>{s.summary.totalFindings} findings · {s.summary.fixedVerified} fixed</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="rail-card">
          <h3><TerminalSquare size={13} /> Activity</h3>
          <div className="rail-terminal" aria-label="Agent activity log">
            {log.map((item, i) => (
              <div key={i} className={item.cls ? `tl-${item.cls}` : undefined}>
                {item.text}
              </div>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
}
