import { useEffect, useMemo, useState } from 'react';
import { Blocks, Check, Copy, KeyRound, RefreshCw, Search, ShieldCheck, Trash2 } from 'lucide-react';

const CONFIG_SNIPPET = `{
  "mcpServers": {
    "gateloom": {
      "command": "node",
      "args": ["/absolute/path/to/GateLoom/server/dist/src/mcp/server.js"],
      "env": {}
    }
  }
}`;

interface McpToolMeta {
  name: string;
  category: 'Scan' | 'GitHub' | 'Supply Chain' | 'SAST' | 'Runtime' | 'Ops';
  desc: string;
}

const MCP_TOOLS: McpToolMeta[] = [
  { name: 'gateloom_scan_repo', category: 'Scan', desc: 'Scan a GitHub repository (public or private with token)' },
  { name: 'gateloom_scan_local', category: 'Scan', desc: 'Scan a local workspace path or config file' },
  { name: 'gateloom_list_scans', category: 'Ops', desc: 'List saved GateLoom scans stored by this server' },
  { name: 'gateloom_get_scan', category: 'Ops', desc: 'Fetch findings, chains, agents, diff, and audit trail' },
  { name: 'gateloom_doctor', category: 'Ops', desc: 'Report runtime info, provider mode, and active model' },
  { name: 'gateloom_header_scan', category: 'Runtime', desc: 'SSRF-safe HTTP/TLS security header audit (Grade A–F)' },
  { name: 'gateloom_osv_audit', category: 'Supply Chain', desc: 'Live OSV.dev CVE lookup across 6 lockfile ecosystems' },
  { name: 'gateloom_repo_posture', category: 'GitHub', desc: 'Check branch protection, Dependabot, and secret scanning' },
  { name: 'gateloom_export_sarif', category: 'Ops', desc: 'Export a saved scan as SARIF 2.1.0 JSON' },
  { name: 'gateloom_explain', category: 'Ops', desc: 'Explain CF-001..CF-008 chains or any rule ID' },
  { name: 'gateloom_github_get_pr_diff', category: 'GitHub', desc: 'Fetch the unified diff of a GitHub Pull Request' },
  { name: 'gateloom_github_comment_pr', category: 'GitHub', desc: 'Post a security review summary comment on a PR' },
  { name: 'gateloom_github_list_branches', category: 'GitHub', desc: 'List branches and protection status in a repo' },
  { name: 'gateloom_github_create_branch', category: 'GitHub', desc: 'Create a new branch from a base branch' },
  { name: 'gateloom_github_search_code', category: 'GitHub', desc: 'Search code in a repo for risky patterns' },
  { name: 'gateloom_github_bump_cve_pr', category: 'GitHub', desc: 'Open a single-package bump PR for an OSV-CVE fix' },
  { name: 'gateloom_runtime_probe', category: 'Runtime', desc: 'SSRF-safe live surface probe & exposure checks' },
  { name: 'gateloom_scan_image', category: 'Runtime', desc: 'Container OS/layer CVE scan via Trivy or static fallback' },
  { name: 'gateloom_ast_sast', category: 'SAST', desc: 'TypeScript AST + taint analysis (SQLi, CMDi, SSRF)' },
  { name: 'gateloom_github_pr_gate', category: 'GitHub', desc: 'Native PR Gate Check Run + inline annotations + comment' },
  { name: 'gateloom_reachability_audit', category: 'Supply Chain', desc: 'AST reachability for vulnerable OSV-CVE packages' },
  { name: 'gateloom_supply_chain_behavior', category: 'Supply Chain', desc: 'Typosquats, install scripts, obfuscation, exfil combos' },
  { name: 'gateloom_polyglot_sast', category: 'SAST', desc: 'Multi-language SAST (TS/JS, Python, Go, Java, Rust, C++)' },
  { name: 'gateloom_custom_rules', category: 'SAST', desc: 'Evaluate .gateloom/rules.yml org policy rules' },
  { name: 'gateloom_ci_harden', category: 'GitHub', desc: 'Audit workflows & generate Harden-Runner policy' },
  { name: 'gateloom_inspect_tarball', category: 'Supply Chain', desc: 'In-memory npm tarball behavioral inspection' },
];

function sessionAuthHeaders(): Record<string, string> {
  try {
    const token = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('gateloom-session-token') : null;
    return token ? { Authorization: `Bearer ${token}` } : {};
  } catch {
    return {};
  }
}

export function McpPanel() {
  const [copied, setCopied] = useState(false);
  const [remoteCopied, setRemoteCopied] = useState(false);
  const [tokenCopied, setTokenCopied] = useState(false);
  const [query, setQuery] = useState('');
  const [mcpStatus, setMcpStatus] = useState<{ active: boolean; expiresAt: string | null } | null>(null);
  const [issuedToken, setIssuedToken] = useState<string | null>(null);
  const [tokenBusy, setTokenBusy] = useState(false);
  const [tokenMsg, setTokenMsg] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/auth/mcp-token', { credentials: 'include', headers: sessionAuthHeaders() })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { active?: boolean; expiresAt?: string | null } | null) => {
        if (data) setMcpStatus({ active: Boolean(data.active), expiresAt: data.expiresAt ?? null });
      })
      .catch(() => {});
  }, []);

  async function generateToken() {
    setTokenBusy(true);
    setTokenMsg(null);
    try {
      const res = await fetch('/api/auth/mcp-token', {
        method: 'POST',
        credentials: 'include',
        headers: sessionAuthHeaders(),
      });
      const data = (await res.json()) as { token?: string; expiresAt?: string; error?: string };
      if (!res.ok || !data.token) {
        setTokenMsg(data.error ?? 'Sign in first to generate a personal MCP token.');
        return;
      }
      setIssuedToken(data.token);
      setMcpStatus({ active: true, expiresAt: data.expiresAt ?? null });
      setTokenMsg('Token generated — copy it now. It is stored hashed and will not be shown again.');
    } catch (err) {
      setTokenMsg(String(err));
    } finally {
      setTokenBusy(false);
    }
  }

  async function revokeToken() {
    setTokenBusy(true);
    setTokenMsg(null);
    try {
      const res = await fetch('/api/auth/mcp-token', {
        method: 'DELETE',
        credentials: 'include',
        headers: sessionAuthHeaders(),
      });
      if (res.ok) {
        setIssuedToken(null);
        setMcpStatus({ active: false, expiresAt: null });
        setTokenMsg('Personal MCP token revoked immediately.');
      }
    } finally {
      setTokenBusy(false);
    }
  }

  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'http://localhost:8787';

  const remoteSnippet = `{
  "mcpServers": {
    "gateloom-remote": {
      "url": "${origin}/mcp",
      "headers": {
        "Authorization": "Bearer ${issuedToken ?? '<YOUR_GL_MCP_TOKEN>'}"
      }
    }
  }
}`;

  const filteredTools = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return MCP_TOOLS;
    return MCP_TOOLS.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.desc.toLowerCase().includes(q),
    );
  }, [query]);

  async function copyText(text: string, onDone: (v: boolean) => void) {
    try {
      await navigator.clipboard.writeText(text);
      onDone(true);
      setTimeout(() => onDone(false), 2000);
    } catch {
      onDone(false);
    }
  }

  return (
    <>
      <section className="card">
        <div className="mcp-head">
          <div>
            <h2 className="mcp-title">
              <Blocks size={18} style={{ color: 'var(--accent)' }} />
              MCP Server — connect GateLoom to your AI client
            </h2>
            <p className="muted" style={{ margin: '6px 0 0', fontSize: 12.5, lineHeight: 1.5 }}>
              Connect Cursor, Claude Desktop, or Antigravity directly to GateLoom over <strong>stdio</strong> or{' '}
              <strong>Streamable HTTP</strong>. Clients get structured findings, chains, diffs, and all{' '}
              <strong>{MCP_TOOLS.length}</strong> security tools.
            </p>
          </div>
          <span className="mcp-count-pill">{MCP_TOOLS.length} tools</span>
        </div>

        <div className="mcp-code-card" style={{ marginTop: 0 }}>
          <div className="mcp-code-bar">
            <div className="mcp-code-meta">
              <KeyRound size={14} style={{ color: 'var(--accent)' }} />
              <span className="mcp-code-title">Your Personal MCP Token</span>
              {mcpStatus?.active ? (
                <span className="mcp-transport-badge mcp-transport-http">Active</span>
              ) : (
                <span className="mcp-transport-badge">Not set</span>
              )}
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button
                className="btn btn-primary mcp-copy-btn"
                type="button"
                disabled={tokenBusy}
                onClick={() => void generateToken()}
              >
                <RefreshCw size={12} />
                {mcpStatus?.active ? 'Rotate token' : 'Generate token'}
              </button>
              {mcpStatus?.active && (
                <button
                  className="btn btn-danger-outline mcp-copy-btn"
                  type="button"
                  disabled={tokenBusy}
                  onClick={() => void revokeToken()}
                >
                  <Trash2 size={12} /> Revoke
                </button>
              )}
            </div>
          </div>
          <div style={{ padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="settings-safe-banner" style={{ margin: 0, padding: '8px 10px' }}>
              <ShieldCheck size={14} />
              <span>
                Per-user isolated token — connects VS Code, Cursor, Claude Desktop, or Antigravity to{' '}
                <strong>your own GateLoom account</strong> (`tenant_id`). Stored as a SHA-256 hash only; expires in 90 days.
              </span>
            </div>
            {issuedToken && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <code style={{ flex: 1, minWidth: 180, fontSize: 11.5, padding: '7px 10px', borderRadius: 7, background: 'var(--bg)', border: '1px solid var(--border-strong)', wordBreak: 'break-all' }}>
                  {issuedToken}
                </code>
                <button
                  className="btn btn-ghost mcp-copy-btn"
                  type="button"
                  onClick={() => void copyText(issuedToken, setTokenCopied)}
                >
                  {tokenCopied ? <Check size={13} /> : <Copy size={13} />}
                  {tokenCopied ? 'Copied' : 'Copy token'}
                </button>
              </div>
            )}
            {tokenMsg && <span className="muted" style={{ fontSize: 11.5 }}>{tokenMsg}</span>}
            {!issuedToken && mcpStatus?.active && mcpStatus.expiresAt && (
              <span className="muted" style={{ fontSize: 11.5 }}>
                Active token expires on {new Date(mcpStatus.expiresAt).toLocaleDateString()}. Rotate to generate a new value.
              </span>
            )}
          </div>
        </div>

        <div className="mcp-code-card">
          <div className="mcp-code-bar">
            <div className="mcp-code-meta">
              <span className="mcp-transport-badge">stdio</span>
              <span className="mcp-code-title">Local MCP config (CLI / desktop)</span>
            </div>
            <button
              className="btn btn-ghost mcp-copy-btn"
              type="button"
              onClick={() => void copyText(CONFIG_SNIPPET, setCopied)}
            >
              {copied ? <Check size={13} /> : <Copy size={13} />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
          <pre className="mcp-code-pre">{CONFIG_SNIPPET}</pre>
        </div>

        <p className="mcp-note">
          Build first with <code>cd server && npm run build</code>, then test standalone via{' '}
          <code>npm run mcp</code>. Add <code>GITHUB_TOKEN</code> to <code>env</code> only for private repos.
        </p>

        <div className="mcp-code-card">
          <div className="mcp-code-bar">
            <div className="mcp-code-meta">
              <span className="mcp-transport-badge mcp-transport-http">HTTP</span>
              <span className="mcp-code-title">Remote MCP (Streamable HTTP · {origin}/mcp)</span>
            </div>
            <button
              className="btn btn-ghost mcp-copy-btn"
              type="button"
              onClick={() => void copyText(remoteSnippet, setRemoteCopied)}
            >
              {remoteCopied ? <Check size={13} /> : <Copy size={13} />}
              {remoteCopied ? 'Copied' : 'Copy'}
            </button>
          </div>
          <pre className="mcp-code-pre">{remoteSnippet}</pre>
        </div>

        <p className="mcp-note">
          Generate your personal token above and paste the JSON into VS Code / Cursor / Claude Desktop — all scans stay isolated to your account.
        </p>
      </section>

      <section className="card">
        <div className="mcp-tools-head">
          <h2>Available MCP tools</h2>
          <div className="mcp-tools-right">
            <div className="mcp-search-wrap">
              <Search size={13} />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter tools…"
                aria-label="Filter MCP tools"
              />
            </div>
            <span className="mcp-count-pill">
              {filteredTools.length} / {MCP_TOOLS.length}
            </span>
          </div>
        </div>

        <div className="mcp-tools-grid">
          {filteredTools.map((tool) => (
            <div key={tool.name} className="mcp-tool-card">
              <div className="mcp-tool-top">
                <code className="mcp-tool-name">{tool.name}</code>
                <span className="mcp-tool-cat">{tool.category}</span>
              </div>
              <p className="mcp-tool-desc">{tool.desc}</p>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
