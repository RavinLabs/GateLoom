import { useState } from 'react';
import {
  ArrowRight,
  Blocks,
  Check,
  Copy,
  Database,
  GitBranch,
  KeyRound,
  Lock,
  Radar,
  ShieldCheck,
  TerminalSquare,
} from 'lucide-react';

const REMOTE_CONFIG = `{
  "mcpServers": {
    "gateloom-remote": {
      "url": "https://gateloom.averqel.com/mcp",
      "headers": {
        "Authorization": "Bearer gl_mcp_<YOUR_PERSONAL_TOKEN>"
      }
    }
  }
}`;

const STDIO_CONFIG = `{
  "mcpServers": {
    "gateloom": {
      "command": "node",
      "args": ["/path/to/GateLoom/server/dist/src/mcp/server.js"],
      "env": {}
    }
  }
}`;

const TOOL_GROUPS = [
  {
    name: 'GitHub & PR Gate',
    count: 9,
    icon: GitBranch,
    items: 'PR Gate Check Run, repo posture, PR diff/comment, branches, code search, CVE bump PR, CI harden',
  },
  {
    name: 'Supply Chain',
    count: 4,
    icon: ShieldCheck,
    items: '6-lockfile OSV.dev CVEs, AST reachability, pre-advisory malware checks, npm tarball inspector',
  },
  {
    name: 'SAST & Rules',
    count: 3,
    icon: TerminalSquare,
    items: 'TypeScript AST taint SAST, polyglot SAST (6 languages), .gateloom/rules.yml DSL',
  },
  {
    name: 'Runtime & Containers',
    count: 3,
    icon: Radar,
    items: 'SSRF-safe header audit (A–F), live surface probe, Trivy container image CVE scan',
  },
  {
    name: 'Scan & Receipts',
    count: 7,
    icon: Database,
    items: 'scan_repo, scan_local, list/get scans, SARIF 2.1.0 export, explain (CF-001–CF-008), doctor',
  },
];

const SECURITY_PILLS = [
  '401 auth required',
  'SHA-256 hashed tokens',
  '90-day expiry',
  'Rotate / revoke anytime',
  'Per-user tenant_id',
  'Zero source stored',
];

export function McpShowcaseSection() {
  const [tab, setTab] = useState<'http' | 'stdio'>('http');
  const [copied, setCopied] = useState(false);

  const snippet = tab === 'http' ? REMOTE_CONFIG : STDIO_CONFIG;

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(snippet);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section id="mcp" className="section-band">
      <div className="container-site">
        <div className="section-header">
          <span className="kicker">Remote &amp; Local MCP Server · 26 Tools</span>
          <h2>Plug GateLoom straight into VS Code, Cursor, Claude, or Antigravity.</h2>
          <p>
            Every signed-in user gets an isolated personal token (<code>gl_mcp_…</code>) hashed with SHA-256.
            Connect over Streamable HTTP or local stdio — all scans, diffs, and receipts stay strictly scoped to your account.
          </p>
        </div>

        {/* Visual 4-step Connectivity Infographic */}
        <div className="grid gap-3 md:grid-cols-[1fr_auto_1fr_auto_1fr_auto_1fr] md:items-stretch">
          <article className="card flex flex-col justify-between border-white/[0.12] bg-white/[0.025]">
            <div className="flex items-center gap-2 text-xs font-semibold text-accent">
              <TerminalSquare size={15} />
              <span>01 · AI CLIENT</span>
            </div>
            <h3 className="mt-3 text-base font-semibold text-text">Any MCP app</h3>
            <p className="mt-1.5 text-xs leading-5 text-muted">
              VS Code, Cursor, Claude Desktop, Antigravity, or custom JSON-RPC agents.
            </p>
          </article>

          <div className="hidden place-items-center text-accent/60 md:grid" aria-hidden="true">
            <ArrowRight size={18} />
          </div>

          <article className="card flex flex-col justify-between border-accent/25 bg-accent/[0.05]">
            <div className="flex items-center gap-2 text-xs font-semibold text-accent">
              <KeyRound size={15} />
              <span>02 · AUTH TOKEN</span>
            </div>
            <h3 className="mt-3 text-base font-semibold text-text">Personal <code>gl_mcp_…</code></h3>
            <p className="mt-1.5 text-xs leading-5 text-muted">
              Generated after GitHub login (<code>read:user user:email</code>). Verified via SHA-256 hash; fails closed with HTTP <code>401</code>.
            </p>
          </article>

          <div className="hidden place-items-center text-accent/60 md:grid" aria-hidden="true">
            <ArrowRight size={18} />
          </div>

          <article className="card flex flex-col justify-between border-emerald-400/25 bg-emerald-400/[0.04]">
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
              <Blocks size={15} />
              <span>03 · /MCP GATEWAY</span>
            </div>
            <h3 className="mt-3 text-base font-semibold text-text">26 live tools</h3>
            <p className="mt-1.5 text-xs leading-5 text-muted">
              Streamable HTTP (<code>/mcp</code>) or local <code>stdio</code> running deterministic parsers, AST taint, OSV.dev, and PR Gate.
            </p>
          </article>

          <div className="hidden place-items-center text-accent/60 md:grid" aria-hidden="true">
            <ArrowRight size={18} />
          </div>

          <article className="card flex flex-col justify-between border-white/[0.12] bg-white/[0.025]">
            <div className="flex items-center gap-2 text-xs font-semibold text-sky-300">
              <Database size={15} />
              <span>04 · ISOLATED</span>
            </div>
            <h3 className="mt-3 text-base font-semibold text-text">Your <code>tenant_id</code></h3>
            <p className="mt-1.5 text-xs leading-5 text-muted">
              GitHub repos fetched in memory only. Scan receipts, SARIF, and hash-chained logs stay strictly isolated per user.
            </p>
          </article>
        </div>

        {/* Security Guarantees Strip */}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          {SECURITY_PILLS.map((pill) => (
            <span
              key={pill}
              className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-400/[0.06] px-3 py-1 font-mono text-[11px] font-medium text-emerald-200"
            >
              <Lock size={11} />
              {pill}
            </span>
          ))}
        </div>

        {/* Bottom 2-column: Exposed Tool Categories + Copyable Config */}
        <div className="mt-8 grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
          <div className="grid gap-3 sm:grid-cols-2">
            {TOOL_GROUPS.map(({ name, count, icon: Icon, items }) => (
              <article key={name} className="card flex flex-col gap-2 p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-sm font-semibold text-text">
                    <Icon size={15} className="text-accent" />
                    {name}
                  </span>
                  <span className="rounded-full border border-accent/25 bg-accent/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-accent">
                    {count}
                  </span>
                </div>
                <p className="text-xs leading-5 text-muted">{items}</p>
              </article>
            ))}
          </div>

          <div className="flex flex-col overflow-hidden rounded-2xl border border-white/[0.12] bg-[#070b12]">
            <div className="flex items-center justify-between gap-2 border-b border-white/[0.08] bg-white/[0.03] px-4 py-2.5">
              <div className="inline-flex rounded-lg border border-white/[0.1] bg-black/30 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setTab('http')}
                  className={`rounded-md px-3 py-1 font-medium transition ${
                    tab === 'http' ? 'bg-accent/20 text-accent' : 'text-muted hover:text-text'
                  }`}
                >
                  Remote HTTP
                </button>
                <button
                  type="button"
                  onClick={() => setTab('stdio')}
                  className={`rounded-md px-3 py-1 font-medium transition ${
                    tab === 'stdio' ? 'bg-accent/20 text-accent' : 'text-muted hover:text-text'
                  }`}
                >
                  Local stdio
                </button>
              </div>
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.04] px-2.5 py-1 text-xs font-medium text-text transition hover:border-accent/40 hover:bg-accent/10"
              >
                {copied ? <Check size={13} className="text-emerald-300" /> : <Copy size={13} />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
            <pre className="flex-1 overflow-x-auto p-4 font-mono text-[12px] leading-6 text-slate-200">
              {snippet}
            </pre>
            <div className="border-t border-white/[0.08] bg-white/[0.02] px-4 py-2.5 text-[11.5px] text-muted">
              {tab === 'http'
                ? 'Generate your personal token in Settings → Integrations after signing in.'
                : 'Build once with cd server && npm run build, then run npm run mcp.'}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
