import {
  Box,
  Braces,
  Cloud,
  FileCode2,
  KeyRound,
  Layers3,
  PackageCheck,
  ShieldCheck,
  Terminal,
  Workflow,
} from 'lucide-react';

export const PIPELINE_STAGES = [
  ['01', 'Collect', 'Adaptive full-tree discovery reads up to 60 prioritized files across 8 categories (8× parallel fetch, 2 MB lockfiles) in memory with zero cloning, plus persistent SQLite repo caching.'],
  ['02', 'Scan & CVE audit', 'Parse YAML/JSON/AST and run deterministic rules (GH-*, CI-*, DF-*, DC-*, K8S-*, IAC-*, SRV-*, PKG-*, SEC-*, GOV-*), TypeScript taint SAST, app-security code checks, and 6-lockfile paginated OSV.dev CVEs.'],
  ['03', 'Correlate', 'Connect evidence into cross-file chains (CF-001–CF-008) across CI/CD, containers, Kubernetes, IaC, serverless, supply chain, and config hygiene.'],
  ['04', 'Patch + verify', 'Apply deterministic candidate patches, re-parse and re-scan them in memory, retry within a two-attempt bound, or open a gateloom/fix-* PR.'],
  ['05', 'Advise', 'When configured, an LLM adds advisory context to chain explanations and streams OpenUI Lang dashboards. It cannot change rule results or suppress findings.'],
  ['06', 'Graph + export', 'Build the blast-radius graph, export git diff / audit.json / SARIF 2.1.0, and seal typed events in a SHA-256 hash-chained audit trail.'],
] as const;

export const RULE_GROUPS = [
  {
    title: 'CI/CD Pipelines (GH-*, CI-*)',
    icon: Workflow,
    tone: 'text-accent',
    iconBg: 'border-accent/20 bg-accent/10',
    items: [
      'GitHub Actions, GitLab CI, Azure, Jenkins, CircleCI, Bitbucket',
      'Permissions, write-all & unsafe pull_request_target',
      'Remote curl-to-shell and unpinned actions',
      'Hardcoded secrets and secret build arguments',
    ],
  },
  {
    title: 'Containers & Compose (DF-*, DC-*)',
    icon: Box,
    tone: 'text-green',
    iconBg: 'border-green/20 bg-green/10',
    items: [
      'Root user, broad chmod & secret ARG/ENV values',
      'Unpinned base images and remote ADD URLs',
      'Privileged containers and docker.sock mounts',
      'Public database ports and missing hardening',
    ],
  },
  {
    title: 'Kubernetes & Helm (K8S-*)',
    icon: Layers3,
    tone: 'text-violet-300',
    iconBg: 'border-violet-400/20 bg-violet-400/10',
    items: [
      'Privileged containers (K8S-001)',
      'hostNetwork exposure (K8S-002)',
      'runAsUser: 0 root execution (K8S-003)',
      'Unpinned :latest container images (K8S-004)',
    ],
  },
  {
    title: 'Infrastructure as Code (IAC-*)',
    icon: Cloud,
    tone: 'text-amber',
    iconBg: 'border-amber/20 bg-amber/10',
    items: [
      'Terraform, Pulumi, CloudFormation & Bicep',
      'Public 0.0.0.0/0 CIDR ingress (IAC-001)',
      'Public-read storage bucket ACLs (IAC-002)',
      'Wildcard IAM policies & hardcoded secrets (IAC-003/004)',
    ],
  },
  {
    title: 'Serverless & Edge (SRV-*)',
    icon: FileCode2,
    tone: 'text-accent',
    iconBg: 'border-accent/20 bg-accent/10',
    items: [
      'vercel.json, netlify.toml, wrangler.toml, fly.toml, render.yaml, serverless.yml',
      'Permissive wildcard CORS headers (SRV-001)',
      'Insecure HTTP upstream rewrites (SRV-002)',
      'Hardcoded deployment secrets (SRV-003)',
    ],
  },
  {
    title: 'Package & Supply Chain (PKG-*)',
    icon: PackageCheck,
    tone: 'text-green',
    iconBg: 'border-green/20 bg-green/10',
    items: [
      'package.json, package-lock, pnpm-lock, yarn.lock, requirements.txt, go.sum, Cargo.lock',
      'Live paginated OSV.dev CVE lookup (OSV-CVE, up to 500 pkgs)',
      'Lifecycle scripts executing curl/shell (PKG-002)',
      'Insecure HTTP registry/package URLs (PKG-003)',
    ],
  },
  {
    title: 'Secrets & Config Hygiene (SEC-*)',
    icon: KeyRound,
    tone: 'text-red',
    iconBg: 'border-red/20 bg-red/10',
    items: [
      '.env.example, nginx.conf, Caddyfile, traefik*.yml & app configs',
      'Hardcoded API keys, tokens & private keys (SEC-001)',
      'Disabled TLS certificate verification (SEC-002)',
    ],
  },
  {
    title: 'Repo Governance & Policy (GOV-*)',
    icon: ShieldCheck,
    tone: 'text-violet-300',
    iconBg: 'border-violet-400/20 bg-violet-400/10',
    items: [
      'SECURITY.md, CODEOWNERS, dependabot.yml, .pre-commit-config.yaml, tsconfig.json',
      'Missing CI workflows & CODEOWNERS (GOV-NO-CI, GOV-NO-CODEOWNERS)',
      'Disabled TypeScript strict & noImplicitAny checks (GOV-001/002)',
    ],
  },
];

export const ARCHITECTURE_SURFACES = [
  { title: 'CLI + TUI', detail: 'Scan and inspect from a terminal, with local or server-backed operation.', icon: Terminal, href: '/docs' },
  { title: 'Web dashboard', detail: 'Review findings, graph, diff, audit trail, history and settings.', icon: Workflow, href: '/features' },
  { title: 'Desktop app', detail: 'Electron window around the same web interface and local server.', icon: Box, href: '/download' },
  { title: 'MCP server', detail: 'Make scan and history tools available to compatible AI clients.', icon: Braces, href: '/docs' },
];
