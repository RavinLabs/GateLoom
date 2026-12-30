import { scanUrlSecurityHeaders } from '../browserScanner.js';
import { collectConfigFiles } from '../cli/collect.js';
import { resolveProviderConfig } from '../config.js';
import { fetchGitHubRepoSnapshot } from '../github.js';
import { executeScanPipeline } from '../pipeline.js';
import { runOsvLockfileAudit } from '../scanner/osvAudit.js';
import { fetchGitHubRepoPosture, postureSnapshotToFindings } from '../scanner/repoPosture.js';
import { buildSarifReport } from '../scanner/sarif.js';
import { RunStore } from '../store.js';
import type { ScanRun, ScannedFileInput } from '../types.js';
const store = new RunStore();
export interface McpToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}
export const MCP_TOOLS: McpToolDefinition[] = [
  {
    name: 'gateloom_scan_repo',
    description:
      'Fetch Dockerfile/compose/GitHub-workflow configs from a GitHub repo (public, or private with token) and run a full GateLoom scan.',
    inputSchema: {
      type: 'object',
      required: ['repoUrl'],
      properties: {
        repoUrl: { type: 'string', description: 'https://github.com/<owner>/<repo>' },
        githubToken: { type: 'string', description: 'Optional read token for private repos (prefer GITHUB_TOKEN env).' },
        sessionId: { type: 'string', description: 'Optional composer/session thread id stamped on the scan.' },
      },
    },
  },
  {
    name: 'gateloom_scan_local',
    description:
      'Scan a local directory (or single config file) on this machine and run a full GateLoom scan. This is the workspace mode for local agents.',
    inputSchema: {
      type: 'object',
      required: ['path'],
      properties: { path: { type: 'string', description: 'Absolute or relative local path to a repo directory or config file.' }, sessionId: { type: 'string', description: 'Optional composer/session thread id stamped on the scan.' } },
    },
  },
  {
    name: 'gateloom_list_scans',
    description: 'List previous GateLoom scans stored by this MCP server process.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'gateloom_get_scan',
    description: 'Fetch a previous scan (findings, chains, agents, diff, audit trail) by scan id.',
    inputSchema: {
      type: 'object',
      required: ['scanId'],
      properties: { scanId: { type: 'string' } },
    },
  },
  {
    name: 'gateloom_doctor',
    description: 'Report GateLoom runtime info: Node/platform, provider mode and model (never keys).',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'gateloom_header_scan',
    description: 'Run an SSRF-safe HTTP/TLS security header audit (Grade A–F) on a public URL.',
    inputSchema: {
      type: 'object',
      required: ['url'],
      properties: { url: { type: 'string', description: 'Public https:// or http:// URL to audit.' } },
    },
  },
  {
    name: 'gateloom_osv_audit',
    description: 'Run a live multi-ecosystem OSV.dev CVE lookup across lockfiles (npm, pnpm, yarn, PyPI, Go, crates.io; up to 500 packages).',
    inputSchema: {
      type: 'object',
      required: ['repoUrl'],
      properties: {
        repoUrl: { type: 'string', description: 'https://github.com/<owner>/<repo>' },
        githubToken: { type: 'string', description: 'Optional read token for private repos.' },
      },
    },
  },
  {
    name: 'gateloom_repo_posture',
    description: 'Check GitHub repository security posture (branch protection, required checks, Dependabot, secret scanning).',
    inputSchema: {
      type: 'object',
      required: ['repoUrl'],
      properties: {
        repoUrl: { type: 'string', description: 'https://github.com/<owner>/<repo>' },
        defaultBranch: { type: 'string', description: 'Branch name (defaults to main).' },
        githubToken: { type: 'string', description: 'Optional read token for private repos.' },
      },
    },
  },
  {
    name: 'gateloom_export_sarif',
    description: 'Export a saved scan run as valid SARIF 2.1.0 JSON for GitHub Security → Code Scanning.',
    inputSchema: {
      type: 'object',
      required: ['scanId'],
      properties: { scanId: { type: 'string' } },
    },
  },
  {
    name: 'gateloom_explain',
    description: 'Explain a cross-file chain (CF-001..CF-008) or rule ID (GH-*, DF-*, DC-*, K8S-*, IAC-*, SRV-*, PKG-*, OSV-CVE, APP-*, SEC-*, GOV-*, CI-*) from the latest scan.',
    inputSchema: {
      type: 'object',
      required: ['id'],
      properties: { id: { type: 'string' } },
    },
  },
];
function summarizeRun(run: ScanRun): Record<string, unknown> {
  return {
    scanId: run.id,
    sessionId: run.sessionId ?? null,
    conversationId: run.conversationId ?? null,
    status: run.status,
    sourceRef: run.sourceRef,
    llmMode: run.llmMode,
    summary: run.summary,
    findings: run.findings.map((f) => ({
      ruleId: f.ruleId,
      severity: f.severity,
      status: f.status,
      file: f.filePath,
      line: f.line,
      title: f.title,
    })),
    chains: run.chains.map((c) => ({ chainId: c.chainId, title: c.title, status: c.status, severity: c.severity })),
    agents: run.agents.map((a) => ({ name: a.name, status: a.status, durationMs: a.durationMs ?? null })),
    auditChainValid: run.auditChainValid,
    diff: run.combinedDiff || null,
  };
}
async function runAndStore(sourceRef: string, inputs: ScannedFileInput[], sessionId?: string): Promise<Record<string, unknown>> {
  const run = await executeScanPipeline('paste', sourceRef, inputs, resolveProviderConfig(), { sessionId });
  store.save(run);
  return summarizeRun(run);
}
function sessionArg(args: Record<string, unknown>): string | undefined {
  return typeof args.sessionId === 'string' && args.sessionId.trim() ? args.sessionId.trim() : undefined;
}
function argString(args: Record<string, unknown>, key: string): string {
  const value = args[key];
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new Error(`Tool argument "${key}" must be a non-empty string.`);
  }
  return value;
}
export async function callTool(name: string, rawArgs: unknown): Promise<unknown> {
  const args = (rawArgs ?? {}) as Record<string, unknown>;
  switch (name) {
    case 'gateloom_scan_repo': {
      const repoUrl = argString(args, 'repoUrl');
      const token = typeof args.githubToken === 'string' && args.githubToken ? args.githubToken : undefined;
      const snapshot = await fetchGitHubRepoSnapshot(repoUrl, token);
      const run = await executeScanPipeline('github', repoUrl, snapshot.files, resolveProviderConfig(), {
        sessionId: sessionArg(args),
        coverage: snapshot.coverage,
      });
      store.save(run);
      return summarizeRun(run);
    }
    case 'gateloom_scan_local': {
      const target = argString(args, 'path');
      const inputs = await collectConfigFiles(target);
      return runAndStore(`local:${target}`, inputs, sessionArg(args));
    }
    case 'gateloom_list_scans':
      return store.list();
    case 'gateloom_get_scan': {
      const scanId = argString(args, 'scanId');
      const run = store.get(scanId);
      if (!run) throw new Error(`Scan not found: ${scanId}`);
      return summarizeRun(run);
    }
    case 'gateloom_doctor': {
      const cfg = resolveProviderConfig();
      return {
        node: process.version,
        platform: `${process.platform}/${process.arch}`,
        llmMode: cfg.mode,
        llmModel: cfg.mode === 'live_llm' ? cfg.model : 'none (deterministic fallback)',
      };
    }
    case 'gateloom_header_scan': {
      const url = argString(args, 'url');
      return scanUrlSecurityHeaders(url);
    }
    case 'gateloom_osv_audit': {
      const repoUrl = argString(args, 'repoUrl');
      const token = typeof args.githubToken === 'string' && args.githubToken ? args.githubToken : undefined;
      const snapshot = await fetchGitHubRepoSnapshot(repoUrl, token);
      return runOsvLockfileAudit(snapshot.files);
    }
    case 'gateloom_repo_posture': {
      const repoUrl = argString(args, 'repoUrl');
      const m = repoUrl.match(/github\.com\/([^/\s]+)\/([^/\s#?]+)/i);
      if (!m) throw new Error('Provide a valid https://github.com/<owner>/<repo> URL.');
      const token = typeof args.githubToken === 'string' && args.githubToken ? args.githubToken : undefined;
      const branch = typeof args.defaultBranch === 'string' && args.defaultBranch.trim() ? args.defaultBranch.trim() : 'main';
      const owner = m[1];
      const repo = m[2].replace(/\.git$/i, '');
      const posture = await fetchGitHubRepoPosture(owner, repo, branch, token);
      return { owner, repo, branch, posture, findings: postureSnapshotToFindings(posture, branch) };
    }
    case 'gateloom_export_sarif': {
      const scanId = argString(args, 'scanId');
      const run = store.get(scanId);
      if (!run) throw new Error(`Scan not found: ${scanId}`);
      return buildSarifReport(run);
    }
    case 'gateloom_explain': {
      const targetId = argString(args, 'id').toUpperCase();
      const latest = store.list()[0];
      const run = latest ? store.get(latest.id) : null;
      if (!run) throw new Error('No scans stored yet.');
      const chain = run.chains.find((c) => c.chainId.toUpperCase() === targetId);
      if (chain) return chain;
      const matches = run.findings.filter((f) => f.ruleId.toUpperCase() === targetId);
      if (matches.length > 0) return { ruleId: targetId, matches };
      throw new Error(`No chain or rule "${targetId}" found in latest scan ${run.id}.`);
    }
    default:
      throw new Error(`Unknown tool "${name}".`);
  }
}
