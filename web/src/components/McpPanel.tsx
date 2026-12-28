import { useState } from 'react';
import { Blocks, Check, Copy } from 'lucide-react';

const CONFIG_SNIPPET = `{
  "mcpServers": {
    "gateloom": {
      "command": "node",
      "args": ["/absolute/path/to/GateLoom/server/dist/src/mcp/server.js"],
      "env": { "GITHUB_TOKEN": "optional-read-token-for-private-repos" }
    }
  }
}`;

const TOOLS = [
  'gateloom_scan_demo — scan a built-in demo preset',
  'gateloom_scan_repo — scan a GitHub repo (public or private with token)',
  'gateloom_scan_local — scan a local workspace path on this machine',
  'gateloom_list_demos — list demo presets',
  'gateloom_list_scans / gateloom_get_scan — read stored scans',
  'gateloom_doctor — runtime + provider status',
];

export function McpPanel() {
  const [copied, setCopied] = useState(false);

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
          scan a local workspace, a GitHub repo, or a demo — and get findings, chains, agents, and the verified diff back as structured output.
        </p>
        <pre className="diff-box">{CONFIG_SNIPPET}</pre>
        <div className="downloads" style={{ marginTop: 10 }}>
          <button className="btn btn-ghost" onClick={copyConfig}>
            {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? 'Copied' : 'Copy MCP config'}
          </button>
        </div>
        <p className="muted" style={{ marginTop: 10 }}>
          Build first: <code>cd server && npm run build</code>, then run <code>npm run mcp</code> to test the server standalone.
          Replace the path in the snippet with your GateLoom checkout location.
        </p>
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
