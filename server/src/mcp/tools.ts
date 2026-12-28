import { collectConfigFiles } from '../cli/collect.js';
import { resolveProviderConfig } from '../config.js';
import { DEMO_PRESETS } from '../demos.js';
import { fetchGitHubConfigs } from '../github.js';
import { executeScanPipeline } from '../pipeline.js';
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
    name: 'gateloom_scan_demo',
    description: 'Run a GateLoom scan on a built-in demo preset and return findings, chains and verified patch summary.',
    inputSchema: {
      type: 'object',
      properties: { demoId: { type: 'string', description: 'Demo preset id (see gateloom_list_demos).' } },
    },
  },
  {
    name: 'gateloom_list_demos',
    description: 'List built-in GateLoom demo presets.',
    inputSchema: { type: 'object', properties: {} },
  },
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
      properties: { path: { type: 'string', description: 'Absolute or relative local path to a repo directory or config file.' } },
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
];

function summarizeRun(run: ScanRun): Record<string, unknown> {
  return {
    scanId: run.id,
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

async function runAndStore(sourceRef: string, inputs: ScannedFileInput[]): Promise<Record<string, unknown>> {
  const run = await executeScanPipeline('paste', sourceRef, inputs, resolveProviderConfig());
  store.save(run);
  return summarizeRun(run);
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
    case 'gateloom_list_demos':
      return DEMO_PRESETS.map((d) => ({ id: d.id, name: d.name, tagline: d.tagline }));
    case 'gateloom_scan_demo': {
      const demoId = typeof args.demoId === 'string' && args.demoId ? args.demoId : DEMO_PRESETS[0].id;
      const preset = DEMO_PRESETS.find((d) => d.id === demoId);
      if (!preset) throw new Error(`Unknown demo "${demoId}". Call gateloom_list_demos first.`);
      return runAndStore(preset.id, preset.files);
    }
    case 'gateloom_scan_repo': {
      const repoUrl = argString(args, 'repoUrl');
      const token = typeof args.githubToken === 'string' && args.githubToken ? args.githubToken : undefined;
      const inputs = await fetchGitHubConfigs(repoUrl, token);
      return runAndStore(repoUrl, inputs);
    }
    case 'gateloom_scan_local': {
      const target = argString(args, 'path');
      const inputs = await collectConfigFiles(target);
      return runAndStore(`local:${target}`, inputs);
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
    default:
      throw new Error(`Unknown tool "${name}".`);
  }
}
