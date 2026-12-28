import { useState } from 'react';
import { Blocks, Check, Copy } from 'lucide-react';

const CONFIG_SNIPPET = `{
  "mcpServers": {
    "gateloom": {
      "command": "node",
      "args": ["/absolute/path/to/GateLoom/server/dist/src/mcp/server.js"],
      "env": {}
    }
  }
}`;

const REMOTE_SNIPPET = `{
  "mcpServers": {
    "gateloom-remote": {
      "url": "http://localhost:8787/mcp",
      "headers": { "Authorization": "Bearer <GATELOOM_MCP_TOKEN if server requires it>" }
    }
  }
}`;

const TOOLS = [
  'gateloom_scan_repo — scan a GitHub repo (public or private with token)',
  'gateloom_scan_local — scan a local workspace path on this machine',
  'gateloom_list_scans / gateloom_get_scan — read stored scans',
  'gateloom_doctor — runtime + provider status',
];

export function McpPanel() {
  const [copied, setCopied] = useState(false);
  const [remoteCopied, setRemoteCopied] = useState(false);

  async function copyRemoteConfig() {
    try {
      await navigator.clipboard.writeText(REMOTE_SNIPPET);
      setRemoteCopied(true);
      setTimeout(() => setRemoteCopied(false), 2000);
    } catch {
      setRemoteCopied(false);
    }
  }

  async function copyConfig() {
    try {
      await navigator.clipboard.writeText(CONFIG_SNIPPET);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <>
      <section className="card">
        <h2><Blocks size={18} /> MCP Server — connect GateLoom to your AI client</h2>
        <p className="muted">
          GateLoom ships an MCP server over stdio. Any MCP client can then call GateLoom tools directly:
          scan a local workspace or a GitHub repo — and get findings, chains, agents, and the verified diff (when patches were verified; otherwise null) back as structured output.
        </p>
        <pre className="diff-box">{CONFIG_SNIPPET}</pre>
        <div className="downloads" style={{ marginTop: 10 }}>
          <button className="btn btn-ghost" onClick={copyConfig}>
            {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? 'Copied' : 'Copy MCP config'}
          </button>
        </div>
        <p className="muted" style={{ marginTop: 10 }}>
          Build first: <code>cd server && npm run build</code>, then run <code>npm run mcp</code> to test the server standalone.
          Replace the path in the snippet with your GateLoom checkout location. Add "GITHUB_TOKEN" to env only for private repos — a placeholder/invalid token makes GitHub reject even public requests.
        </p>
        <h3 className="subhead">Remote MCP (Streamable HTTP)</h3>
        <p className="muted">
          The same tools over HTTP at <code>/mcp</code> on any running GateLoom server — connect from another machine or an online AI client.
          Servers can require a bearer token via the <code>GATELOOM_MCP_TOKEN</code> environment variable. Replace <code>localhost:8787</code> in the snippet with your server's actual URL; drop the Authorization header if the server has no token configured.
        </p>
        <pre className="diff-box">{REMOTE_SNIPPET}</pre>
        <div className="downloads" style={{ marginTop: 10 }}>
          <button className="btn btn-ghost" onClick={() => void copyRemoteConfig()}>
            {remoteCopied ? <Check size={14} /> : <Copy size={14} />} {remoteCopied ? 'Copied' : 'Copy remote MCP config'}
          </button>
        </div>
      </section>
      <section className="card">
        <h2>Available MCP tools</h2>
        <div className="audit-list">
          {TOOLS.map((t) => (
            <div key={t} className="audit-item">
              <span className="audit-msg">{t}</span>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
