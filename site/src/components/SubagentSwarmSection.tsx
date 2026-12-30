import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  Activity,
  Bot,
  Box,
  Cpu,
  Database,
  GitBranch,
  Globe,
  Layers3,
  PackageSearch,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react';

interface SwarmNode {
  id: string;
  role: string;
  code: string;
  tool: string;
  detail: string;
  timing: string;
  color: string;
  bg: string;
  border: string;
  icon: typeof Bot;
}

const SUBAGENTS: SwarmNode[] = [
  {
    id: 'sub-1',
    role: 'CI/CD Auditor',
    code: ':sub-1',
    tool: 'gateloom_get_scan',
    detail: 'Audits workflows, GH-005 unpinned actions & cross-file chains',
    timing: '20.6s · 3 tools',
    color: '#38bdf8',
    bg: 'rgba(56, 189, 248, 0.1)',
    border: 'rgba(56, 189, 248, 0.35)',
    icon: GitBranch,
  },
  {
    id: 'sub-2',
    role: 'Supply-Chain Scout',
    code: ':sub-2',
    tool: 'gateloom_inspect_tarball',
    detail: 'In-memory npm tarball check — install hooks & obfuscation',
    timing: '11.8s · 1 tool',
    color: '#34d399',
    bg: 'rgba(52, 211, 153, 0.1)',
    border: 'rgba(52, 211, 153, 0.35)',
    icon: PackageSearch,
  },
  {
    id: 'sub-3',
    role: 'Runtime Prober',
    code: ':sub-3',
    tool: 'gateloom_runtime_probe',
    detail: 'SSRF-safe HTTP/TLS header audit & browser surface check',
    timing: '25.0s · 2 tools',
    color: '#c084fc',
    bg: 'rgba(192, 132, 252, 0.1)',
    border: 'rgba(192, 132, 252, 0.35)',
    icon: Globe,
  },
  {
    id: 'sub-4',
    role: 'AST Taint SAST',
    code: ':sub-4',
    tool: 'gateloom_ast_sast',
    detail: 'TypeScript compiler AST taint flow & polyglot SAST checks',
    timing: 'On demand',
    color: '#fbbf24',
    bg: 'rgba(251, 191, 36, 0.1)',
    border: 'rgba(251, 191, 36, 0.35)',
    icon: ShieldCheck,
  },
  {
    id: 'sub-5',
    role: 'CVE Reachability',
    code: ':sub-5',
    tool: 'gateloom_reachability_audit',
    detail: '6-lockfile OSV.dev audit filtered to reachable call paths',
    timing: 'On demand',
    color: '#fb7185',
    bg: 'rgba(251, 113, 133, 0.1)',
    border: 'rgba(251, 113, 133, 0.35)',
    icon: Activity,
  },
  {
    id: 'sub-6',
    role: 'Container Scanner',
    code: ':sub-6',
    tool: 'gateloom_scan_image',
    detail: 'Trivy-backed OS & layer CVE scan with patch guidance',
    timing: 'On demand',
    color: '#60a5fa',
    bg: 'rgba(96, 165, 250, 0.1)',
    border: 'rgba(96, 165, 250, 0.35)',
    icon: Box,
  },
];

export function SubagentSwarmSection() {
  const [selected, setSelected] = useState<string>('sub-1');
  const activeNode = SUBAGENTS.find((n) => n.id === selected) ?? SUBAGENTS[0];

  return (
    <section id="subagents" className="section-band">
      <div className="container-site">
        <div className="section-header">
          <span className="kicker">
            <Sparkles size={13} /> Autonomous Multi-Agent Swarm
          </span>
          <h2>One brain. Up to 6 parallel specialists.</h2>
          <p>
            The LLM decides autonomously when to work alone and when to delegate mid-task via{' '}
            <code className="font-mono text-accent">gateloom_spawn_subagents</code>.
          </p>
        </div>

        {/* Visual Infographic Canvas */}
        <div className="relative overflow-hidden rounded-3xl border border-white/[0.09] bg-[#070b14] p-6 shadow-2xl shadow-black/50 sm:p-8 lg:p-10">
          {/* Subtle ambient radial glows */}
          <div
            className="pointer-events-none absolute -top-24 left-1/2 h-64 w-[540px] -translate-x-1/2 rounded-full opacity-25 blur-3xl"
            style={{ background: 'radial-gradient(circle, #38bdf8 0%, transparent 70%)' }}
          />
          <div
            className="pointer-events-none absolute -bottom-24 left-1/2 h-56 w-[480px] -translate-x-1/2 rounded-full opacity-20 blur-3xl"
            style={{ background: 'radial-gradient(circle, #34d399 0%, transparent 70%)' }}
          />

          {/* Top KPI strip (real observed smoke-test evidence) */}
          <div className="relative mb-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: 'Parallel speedup', value: '2.3×', sub: '25.0s vs 57.4s', accent: '#34d399' },
              { label: 'Composer tools', value: '48', sub: '47 worker + spawn', accent: '#38bdf8' },
              { label: 'Max swarm size', value: '6', sub: 'LLM picks 1–6', accent: '#c084fc' },
              { label: 'Loop guardrail', value: '3×', sub: 'Smart repeat stop', accent: '#fbbf24' },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-2xl border border-white/[0.08] bg-white/[0.025] px-4 py-3 text-center backdrop-blur-sm"
              >
                <div className="font-mono text-2xl font-bold tracking-tight" style={{ color: stat.accent }}>
                  {stat.value}
                </div>
                <div className="mt-0.5 text-xs font-medium text-text">{stat.label}</div>
                <div className="font-mono text-[10px] text-faint">{stat.sub}</div>
              </div>
            ))}
          </div>

          {/* Tier 1: Main Orchestrator Node */}
          <div className="relative flex flex-col items-center">
            <motion.div
              initial={{ opacity: 0, y: -12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{ duration: 0.45 }}
              className="relative z-10 w-full max-w-md rounded-2xl border border-sky-400/40 bg-gradient-to-b from-sky-500/15 to-slate-900/90 px-5 py-4 shadow-lg shadow-sky-500/10"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-xl border border-sky-400/40 bg-sky-500/20 text-sky-300">
                    <Cpu size={20} />
                  </span>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-white">Main Composer Agent</span>
                      <span className="rounded-full border border-sky-400/30 bg-sky-500/15 px-2 py-0.5 font-mono text-[10px] text-sky-200">
                        depth=0
                      </span>
                    </div>
                    <div className="font-mono text-[11px] text-slate-400">
                      agent-main-7hot3b · uncapped · tool_choice: auto
                    </div>
                  </div>
                </div>
                <motion.span
                  animate={{ opacity: [0.5, 1, 0.5] }}
                  transition={{ duration: 1.8, repeat: Infinity }}
                  className="inline-flex h-2.5 w-2.5 rounded-full bg-emerald-400 shadow-[0_0_10px_#34d399]"
                />
              </div>
            </motion.div>

            {/* Animated Fan-Out Connector Lines */}
            <div className="relative h-14 w-full max-w-4xl">
              <svg
                viewBox="0 0 900 56"
                preserveAspectRatio="none"
                className="h-full w-full"
                aria-hidden="true"
              >
                {[75, 225, 375, 525, 675, 825].map((x, i) => (
                  <g key={x}>
                    <path
                      d={`M 450 0 C 450 28, ${x} 24, ${x} 56`}
                      fill="none"
                      stroke="rgba(148, 163, 184, 0.18)"
                      strokeWidth="1.5"
                    />
                    <motion.path
                      d={`M 450 0 C 450 28, ${x} 24, ${x} 56`}
                      fill="none"
                      stroke={SUBAGENTS[i].color}
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeDasharray="18 220"
                      initial={{ strokeDashoffset: 238 }}
                      animate={{ strokeDashoffset: 0 }}
                      transition={{
                        duration: 2.2,
                        repeat: Infinity,
                        ease: 'linear',
                        delay: i * 0.18,
                      }}
                    />
                  </g>
                ))}
              </svg>
              <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/15 bg-[#0b1020] px-2.5 py-0.5 font-mono text-[10px] font-medium text-sky-200">
                Promise.allSettled · parallel
              </span>
            </div>

            {/* Tier 2: 6 Parallel Subagent Nodes */}
            <div className="relative z-10 grid w-full gap-3 sm:grid-cols-2 lg:grid-cols-6">
              {SUBAGENTS.map((node, i) => {
                const Icon = node.icon;
                const isActive = node.id === selected;
                return (
                  <motion.button
                    key={node.id}
                    type="button"
                    onClick={() => setSelected(node.id)}
                    initial={{ opacity: 0, y: 12 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.2 }}
                    transition={{ duration: 0.35, delay: i * 0.05 }}
                    whileHover={{ y: -3 }}
                    className="flex flex-col items-start rounded-2xl border p-3.5 text-left transition"
                    style={{
                      background: isActive ? node.bg : 'rgba(15, 23, 42, 0.55)',
                      borderColor: isActive ? node.border : 'rgba(148, 163, 184, 0.14)',
                      boxShadow: isActive ? `0 0 24px ${node.bg}` : 'none',
                    }}
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span
                        className="grid h-8 w-8 place-items-center rounded-lg border"
                        style={{
                          background: node.bg,
                          borderColor: node.border,
                          color: node.color,
                        }}
                      >
                        <Icon size={15} />
                      </span>
                      <span
                        className="font-mono text-[10px] font-semibold"
                        style={{ color: node.color }}
                      >
                        {node.code}
                      </span>
                    </div>
                    <div className="mt-3 text-xs font-semibold text-white">{node.role}</div>
                    <div className="mt-1 truncate w-full font-mono text-[10px] text-slate-400">
                      {node.tool}
                    </div>
                    <div className="mt-2 inline-flex items-center gap-1 rounded-full bg-white/[0.05] px-2 py-0.5 font-mono text-[9.5px] text-slate-300">
                      <Zap size={9} style={{ color: node.color }} />
                      {node.timing}
                    </div>
                  </motion.button>
                );
              })}
            </div>

            {/* Interactive focused inspector pill */}
            <motion.div
              key={activeNode.id}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
              className="mt-4 flex flex-wrap items-center justify-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-4 py-1.5 text-xs text-slate-300"
            >
              <Bot size={13} style={{ color: activeNode.color }} />
              <span className="font-semibold text-white">{activeNode.role}</span>
              <span className="font-mono text-[11px]" style={{ color: activeNode.color }}>
                (agent-main-7hot3b{activeNode.code})
              </span>
              <span className="text-slate-500">·</span>
              <span>{activeNode.detail}</span>
            </motion.div>

            {/* Animated Fan-In Connector Lines */}
            <div className="relative h-12 w-full max-w-4xl">
              <svg
                viewBox="0 0 900 48"
                preserveAspectRatio="none"
                className="h-full w-full"
                aria-hidden="true"
              >
                {[75, 225, 375, 525, 675, 825].map((x, i) => (
                  <g key={x}>
                    <path
                      d={`M ${x} 0 C ${x} 24, 450 20, 450 48`}
                      fill="none"
                      stroke="rgba(148, 163, 184, 0.16)"
                      strokeWidth="1.5"
                    />
                    <motion.path
                      d={`M ${x} 0 C ${x} 24, 450 20, 450 48`}
                      fill="none"
                      stroke={SUBAGENTS[i].color}
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeDasharray="16 220"
                      initial={{ strokeDashoffset: 236 }}
                      animate={{ strokeDashoffset: 0 }}
                      transition={{
                        duration: 2.2,
                        repeat: Infinity,
                        ease: 'linear',
                        delay: 0.7 + i * 0.18,
                      }}
                    />
                  </g>
                ))}
              </svg>
            </div>

            {/* Tier 3: Unified Persistence + Trace + OpenUI Lang Output */}
            <div className="relative z-10 grid w-full max-w-3xl gap-3 sm:grid-cols-3">
              {[
                {
                  icon: Database,
                  title: 'SQLite enc:v2',
                  sub: 'Full subagent tree persisted',
                  color: '#34d399',
                },
                {
                  icon: Layers3,
                  title: 'Trajectory & Trace',
                  sub: 'agentId / parentAgentId',
                  color: '#38bdf8',
                },
                {
                  icon: Sparkles,
                  title: 'OpenUI Lang Output',
                  sub: '28 live dark-mode widgets',
                  color: '#c084fc',
                },
              ].map(({ icon: Icon, title, sub, color }) => (
                <div
                  key={title}
                  className="flex items-center gap-3 rounded-2xl border border-white/10 bg-slate-900/80 px-4 py-3"
                >
                  <span
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/[0.04]"
                    style={{ color }}
                  >
                    <Icon size={16} />
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-white">{title}</div>
                    <div className="truncate font-mono text-[10px] text-slate-400">{sub}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
