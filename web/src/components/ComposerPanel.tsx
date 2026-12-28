import { useEffect, useRef, useState } from 'react';
import { FolderOpen, GitBranch, Send, TerminalSquare } from 'lucide-react';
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
  role: 'user' | 'assistant' | 'system';
  text: string;
  intent?: string;
}

interface ComposerPanelProps {
  run: ScanRun | null;
  history: ScanListItem[];
  llmOverride?: LlmOverride;
  onRunLoaded: (run: ScanRun) => void;
  onOpenScan: (id: string) => void;
  onRefreshHistory: () => void;
}

const QUICK_PROMPTS = [
  'scan my workspace',
  'show last scan',
  'what did you find?',
  'explain CF-001',
  'history',
  'doctor',
];

export function ComposerPanel({ run, history, llmOverride, onRunLoaded, onOpenScan, onRefreshHistory }: ComposerPanelProps) {
  const [messages, setMessages] = useState<Msg[]>([
    {
      role: 'system',
      text: 'GateLoom Composer — operate GateLoom in natural language. Pick a workspace on the right (local path or your connected GitHub), then ask me to scan it. I run the real agents and show results here and in the dashboard views.',
    },
  ]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState<string[]>(['$ gateloom composer ready', '$ native gh + server tools linked']);
  const [wsKind, setWsKind] = useState<WorkspaceKind>('none');
  const [wsValue, setWsValue] = useState('');
  const [ghRepos, setGhRepos] = useState<GitHubRepoSummary[]>([]);
  const [ghInfo, setGhInfo] = useState<string>('checking gh…');
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    fetchGhStatus()
      .then((s) => setGhInfo(s.available ? s.detail : 'gh CLI not found — token connect still available in My GitHub tab'))
      .catch(() => setGhInfo('gh status unavailable'));
    const token = sessionStorage.getItem('gateloom-github-token') ?? '';
    if (token) {
      listGitHubRepos(token)
        .then(setGhRepos)
        .catch(() => setGhRepos([]));
    }
  }, []);

  function appendLog(line: string, cls?: string) {
    setLog((l) => [...l.slice(-60), cls ? `\u0001${cls}\u0001${line}` : line]);
  }

  function workspaceTarget(): string | null {
    if (wsKind === 'github' && wsValue.trim()) return wsValue.trim();
    if (wsKind === 'mine' && wsValue) return `https://github.com/${wsValue}`;
    if (wsKind === 'local' && wsValue.trim()) return wsValue.trim();
    return null;
  }

  async function send(raw?: string) {
    const text = (raw ?? input).trim();
    if (!text || busy) return;
    setInput('');
    setMessages((m) => [...m, { role: 'user', text }]);
    appendLog(`$ composer: ${text}`, 'cmd');

    let effective = text;
    const hasTarget = /https:\/\/github\.com\/|(?:[A-Za-z]:\\)|(?:\/[\w.\-]+)+/.test(text);
    const target = workspaceTarget();
    if (!hasTarget && target && /\b(scan|check|run|analyze|inspect)\b/i.test(text)) {
      effective = `${text} ${target}`;
      appendLog(`$ workspace context applied: ${target}`);
    }

    setBusy(true);
    try {
      const token = sessionStorage.getItem('gateloom-github-token') ?? undefined;
      const res = await postComposer(effective, { githubToken: token, llm: llmOverride });
      setMessages((m) => [...m, { role: 'assistant', text: res.reply, intent: res.intent.kind }]);
      appendLog(`intent=${res.intent.kind} via=${res.intent.via ?? 'rules'}`, 'ok');
      if (res.scan) {
        appendLog(`scan ${res.scan.id} completed — ${res.scan.summary.totalFindings} finding(s)`, 'ok');
        onRunLoaded(res.scan);
      }
      if (res.downloadUrl) appendLog(`download: ${res.downloadUrl}`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Composer request failed';
      setMessages((m) => [...m, { role: 'assistant', text: `Error: ${msg}` }]);
      appendLog(`error: ${msg}`, 'err');
    } finally {
      setBusy(false);
      onRefreshHistory();
    }
  }

  const files = run?.files ?? [];

  return (
    <div className="composer-layout">
      <section className="card composer-main">
        <div className="composer-transcript">
          {messages.map((m, i) => (
            <div key={i} className={`composer-msg composer-msg-${m.role}`}>
              {m.intent && <span className="composer-intent">intent · {m.intent}</span>}
              {m.text}
            </div>
          ))}
          {busy && <div className="composer-msg composer-msg-system">Agents working…</div>}
          <div ref={endRef} />
        </div>
        <form
          className="composer-input-row"
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
        >
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void send();
              }
            }}
            placeholder="Ask GateLoom… e.g. “scan my workspace”, “scan https://github.com/owner/repo”, “explain CF-001”, “doctor”"
            aria-label="Composer message"
            rows={2}
          />
          <button className="btn btn-primary" type="submit" disabled={busy || !input.trim()}>
            <Send size={14} /> {busy ? 'Running…' : 'Run'}
          </button>
        </form>
        <div className="composer-chips">
          {QUICK_PROMPTS.map((q) => (
            <button key={q} className="btn btn-ghost" onClick={() => void send(q)} disabled={busy}>
              {q}
            </button>
          ))}
        </div>
      </section>

      <div className="composer-side">
        <section className="card">
          <h2>{wsKind === 'local' ? <FolderOpen size={16} /> : <GitBranch size={16} />} Workspace</h2>
          <label className="small-label">
            Source
            <select value={wsKind} onChange={(e) => setWsKind(e.target.value as WorkspaceKind)}>
              <option value="none">None (type target in message)</option>
              <option value="github">GitHub repository URL</option>
              <option value="mine">My GitHub (connected repos)</option>
              <option value="local">Local workspace path</option>
            </select>
          </label>
          {wsKind === 'github' && (
            <label className="small-label">
              Repository URL
              <input type="url" value={wsValue} onChange={(e) => setWsValue(e.target.value)} placeholder="https://github.com/owner/repo" />
            </label>
          )}
          {wsKind === 'mine' && (
            <label className="small-label">
              Repository{ghRepos.length === 0 ? ' (connect GitHub in My GitHub tab first)' : ''}
              <select value={wsValue} onChange={(e) => setWsValue(e.target.value)}>
                <option value="">Select a repo…</option>
                {ghRepos.map((r) => (
                  <option key={r.fullName} value={r.fullName}>
                    {r.fullName}{r.private ? ' (private)' : ''}
                  </option>
                ))}
              </select>
            </label>
          )}
          {wsKind === 'local' && (
            <label className="small-label">
              Local path
              <input type="text" value={wsValue} onChange={(e) => setWsValue(e.target.value)} placeholder="C:\\Users\\you\\project or /home/you/project" />
            </label>
          )}
          <p className="muted">Native GitHub CLI: {ghInfo}</p>
          <p className="muted">Selected workspace is applied automatically when you say “scan my workspace”.</p>
        </section>

        <section className="card">
          <h2>Last scan files</h2>
          {files.length === 0 ? (
            <p className="muted">No scan loaded yet.</p>
          ) : (
            <div className="workspace-files">
              {files.map((f) => (
                <div key={f.path}>
                  <code>{f.path}</code>{' '}
                  <span className="muted">
                    · {run ? run.findings.filter((x) => x.filePath === f.path).length : 0} finding(s)
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="card">
          <h2>Recent scans</h2>
          {history.length === 0 ? (
            <p className="muted">No stored scans.</p>
          ) : (
            <div className="history-list">
              {history.slice(0, 6).map((s) => (
                <button key={s.id} className="history-item" onClick={() => onOpenScan(s.id)}>
                  <span className="history-main">
                    <code>{s.sourceRef}</code>
                    <span className="muted">{s.summary.totalFindings} finding(s) · {s.summary.fixedVerified} fixed</span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="card">
          <h2><TerminalSquare size={16} /> Terminal</h2>
          <div className="terminal-log" aria-label="Terminal output">
            {log.map((line, i) => {
              const match = line.match(/^\u0001(cmd|ok|err)\u0001(.*)$/);
              return (
                <div key={i} className={match ? `tl-${match[1]}` : undefined}>
                  {match ? match[2] : line}
                </div>
              );
            })}
          </div>
          <p className="muted" style={{ marginTop: 8 }}>
            Same engine in a real terminal: <code>cd server && npm run gate -- scan &lt;path|url&gt;</code>
          </p>
        </section>
      </div>
    </div>
  );
}
