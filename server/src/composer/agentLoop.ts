import { collectConfigFiles } from '../cli/collect.js';
import type { ProviderConfig } from '../config.js';
import { getGhStatus, getGhToken } from '../ghCli.js';
import { fetchGitHubConfigs } from '../github.js';
import { dispatchWorkflow, listPullRequests, listWorkflowRuns, rerunWorkflowRun } from '../githubOpsApi.js';
import { executeScanPipeline } from '../pipeline.js';
import type { RunStore } from '../store.js';
import type { ScanRun } from '../types.js';

export interface ComposerToolCallRecord {
  name: string;
  args: Record<string, unknown>;
  ok: boolean;
  durationMs: number;
  summary: string;
}

export interface AgentLoopResult {
  reply: string;
  toolCalls: ComposerToolCallRecord[];
  scan?: ScanRun;
}

export interface AgentLoopDeps {
  store: RunStore;
  providerConfig: ProviderConfig;
  sessionId?: string;
  githubToken?: string;
  localPathsAllowed?: boolean;
  maxRounds?: number;
}

const SYSTEM_PROMPT = [
  'You are GateLoom, a concise, accurate security engineering assistant for cross-file CI/CD and container risk verification (.github/workflows/*.yml, Dockerfile, docker-compose*.yml).',
  'Use the provided tools whenever the user asks about repositories, scans, findings, cross-file chains, GitHub PRs, GitHub Actions, or runtime status.',
  'Never invent scan results, SHAs, digests, or tool outputs. If a tool fails or is unavailable, state the exact reason honestly.',
  'For greetings or general questions, respond naturally and concisely.',
].join('\n');

const TOOL_SCHEMAS = [
  {
    type: 'function',
    function: {
      name: 'gateloom_scan_repo',
      description: 'Scan a GitHub repository for cross-file CI/CD and container risks.',
      parameters: {
        type: 'object',
        required: ['repoUrl'],
        properties: {
          repoUrl: { type: 'string', description: 'https://github.com/owner/repo' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'gateloom_scan_local',
      description: 'Scan a local directory for Dockerfile, compose, and workflow risks (requires GATELOOM_ALLOW_LOCAL_PATHS=1).',
      parameters: {
        type: 'object',
        required: ['path'],
        properties: {
          path: { type: 'string', description: 'Local path to repository directory' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'gateloom_list_scans',
      description: 'List recent saved GateLoom scan runs.',
      parameters: { type: 'object', properties: {} },
    },
  },
  {
    type: 'function',
    function: {
      name: 'gateloom_get_scan',
      description: 'Get details (summary, findings, chains, audit status) for a scan ID or the latest scan.',
      parameters: {
        type: 'object',
        properties: {
          scanId: { type: 'string', description: 'Optional scan ID; omits to fetch the latest scan.' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'gateloom_explain',
      description: 'Explain a cross-file chain (CF-001..CF-003) or rule ID (GH-*, DF-*, DC-*) from the latest scan.',
      parameters: {
        type: 'object',
        required: ['id'],
        properties: { id: { type: 'string', description: 'Chain or rule ID (e.g. CF-001, GH-002)' } },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'gateloom_doctor',
      description: 'Inspect Node version, LLM provider mode/model, and native GitHub CLI status.',
      parameters: { type: 'object', properties: {} },
    },
  },
  {
    type: 'function',
    function: {
      name: 'gateloom_list_prs',
      description: 'List open pull requests in a GitHub repository.',
      parameters: {
        type: 'object',
        required: ['repo'],
        properties: { repo: { type: 'string', description: 'owner/repo' } },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'gateloom_list_actions',
      description: 'List recent GitHub Actions workflow runs in a repository.',
      parameters: {
        type: 'object',
        required: ['repo'],
        properties: { repo: { type: 'string', description: 'owner/repo' } },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'gateloom_rerun_action',
      description: 'Trigger a re-run of a GitHub Actions workflow run ID.',
      parameters: {
        type: 'object',
        required: ['repo', 'runId'],
        properties: {
          repo: { type: 'string', description: 'owner/repo' },
          runId: { type: 'number', description: 'Numeric workflow run ID' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'gateloom_dispatch_workflow',
      description: 'Dispatch a GitHub Actions workflow file on a branch.',
      parameters: {
        type: 'object',
        required: ['repo', 'workflow'],
        properties: {
          repo: { type: 'string', description: 'owner/repo' },
          workflow: { type: 'string', description: 'Workflow filename (e.g. ci.yml)' },
          ref: { type: 'string', description: 'Branch/ref (default: main)' },
        },
      },
    },
  },
];

interface ChatToolCall {
  id: string;
  type: 'function';
  function: { name: string; arguments: string };
}

interface ChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  tool_calls?: ChatToolCall[];
  tool_call_id?: string;
}

function summarizeScan(run: ScanRun) {
  return {
    id: run.id,
    sourceRef: run.sourceRef,
    summary: run.summary,
    auditChainValid: run.auditChainValid,
    chains: run.chains.map((c) => ({ chainId: c.chainId, title: c.title, severity: c.severity, status: c.status })),
    findings: run.findings.slice(0, 20).map((f) => ({
      ruleId: f.ruleId,
      severity: f.severity,
      status: f.status,
      filePath: f.filePath,
      line: f.line,
      title: f.title,
    })),
  };
}

async function execTool(
  name: string,
  args: Record<string, unknown>,
  deps: AgentLoopDeps
): Promise<{ output: unknown; summary: string; scan?: ScanRun }> {
  const { store } = deps;
  switch (name) {
    case 'gateloom_doctor': {
      const gh = getGhStatus();
      const out = {
        node: process.version,
        platform: `${process.platform}/${process.arch}`,
        llmMode: deps.providerConfig.mode,
        model: deps.providerConfig.model,
        gh,
      };
      return { output: out, summary: `Node ${process.version} · ${deps.providerConfig.model} · gh ${gh.authenticated ? 'ok' : 'not logged in'}` };
    }
    case 'gateloom_list_scans': {
      const scans = store.list().slice(0, 12);
      return { output: scans, summary: `${scans.length} saved scan(s)` };
    }
    case 'gateloom_get_scan': {
      const id = typeof args.scanId === 'string' && args.scanId.trim() ? args.scanId.trim() : store.list()[0]?.id;
      const run = id ? store.get(id) : undefined;
      if (!run) throw new Error('No matching scan found.');
      return { output: summarizeScan(run), summary: `${run.id}: ${run.summary.totalFindings} finding(s)`, scan: run };
    }
    case 'gateloom_explain': {
      const latestId = store.list()[0]?.id;
      const run = latestId ? store.get(latestId) : undefined;
      if (!run) throw new Error('No active scan yet. Scan a repo first.');
      const q = String(args.id ?? '').toUpperCase();
      const chain = run.chains.find((c) => c.chainId === q);
      if (chain) return { output: chain, summary: `Explained ${chain.chainId}` };
      const finding = run.findings.find((f) => f.ruleId === q);
      if (finding) return { output: finding, summary: `Explained ${finding.ruleId}` };
      throw new Error(`No ${q} found in latest scan ${run.id}.`);
    }
    case 'gateloom_scan_repo': {
      const repoUrl = String(args.repoUrl ?? '').trim();
      const inputs = await fetchGitHubConfigs(repoUrl, deps.githubToken);
      const run = await executeScanPipeline('github', repoUrl, inputs, deps.providerConfig, { sessionId: deps.sessionId });
      store.save(run);
      return { output: summarizeScan(run), summary: `Scanned ${repoUrl}: ${run.summary.totalFindings} finding(s)`, scan: run };
    }
    case 'gateloom_scan_local': {
      if (!deps.localPathsAllowed) {
        throw new Error('Local scanning is disabled on this server (enable GATELOOM_ALLOW_LOCAL_PATHS=1).');
      }
      const target = String(args.path ?? '').trim();
      const inputs = await collectConfigFiles(target);
      const run = await executeScanPipeline('local', `local:${target}`, inputs, deps.providerConfig, { sessionId: deps.sessionId });
      store.save(run);
      return { output: summarizeScan(run), summary: `Scanned ${target}: ${run.summary.totalFindings} finding(s)`, scan: run };
    }
    case 'gateloom_list_prs': {
      const token = deps.githubToken || getGhToken();
      if (!token) throw new Error('Connect GitHub first (Settings → Integrations or `gh auth login`).');
      const repo = String(args.repo ?? '').trim();
      const prs = await listPullRequests(token, repo, 'open', 15);
      return { output: prs, summary: `${prs.length} open PR(s) in ${repo}` };
    }
    case 'gateloom_list_actions': {
      const token = deps.githubToken || getGhToken();
      if (!token) throw new Error('Connect GitHub first (Settings → Integrations or `gh auth login`).');
      const repo = String(args.repo ?? '').trim();
      const runs = await listWorkflowRuns(token, repo, 10);
      return { output: runs, summary: `${runs.length} workflow run(s) in ${repo}` };
    }
    case 'gateloom_rerun_action': {
      const token = deps.githubToken || getGhToken();
      if (!token) throw new Error('Connect GitHub first (requires actions:write scope).');
      const repo = String(args.repo ?? '').trim();
      const runId = Number(args.runId);
      await rerunWorkflowRun(token, repo, runId);
      return { output: { ok: true, repo, runId }, summary: `Re-ran run ${runId} in ${repo}` };
    }
    case 'gateloom_dispatch_workflow': {
      const token = deps.githubToken || getGhToken();
      if (!token) throw new Error('Connect GitHub first (requires actions:write scope).');
      const repo = String(args.repo ?? '').trim();
      const workflow = String(args.workflow ?? '').trim();
      const ref = typeof args.ref === 'string' && args.ref.trim() ? args.ref.trim() : 'main';
      await dispatchWorkflow(token, repo, workflow, ref);
      return { output: { ok: true, repo, workflow, ref }, summary: `Dispatched ${workflow} on ${ref} in ${repo}` };
    }
    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

/**
 * Runs a real multi-turn OpenAI-compatible tool-calling agent loop against GateLoom tools.
 * Returns null if no live LLM is configured or if the endpoint fails / lacks tool support.
 */
export async function runComposerAgentLoop(
  userMessage: string,
  deps: AgentLoopDeps
): Promise<AgentLoopResult | null> {
  const cfg = deps.providerConfig;
  if (cfg.mode !== 'live_llm' || !cfg.baseUrl || !cfg.model) return null;

  const endpoint = `${cfg.baseUrl.replace(/\/$/, '')}/chat/completions`;
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (cfg.apiKey) headers.authorization = `Bearer ${cfg.apiKey}`;

  const messages: ChatMessage[] = [
    { role: 'system', content: SYSTEM_PROMPT },
    { role: 'user', content: userMessage },
  ];
  const toolCalls: ComposerToolCallRecord[] = [];
  let lastScan: ScanRun | undefined;
  const maxRounds = deps.maxRounds ?? 5;

  for (let round = 0; round < maxRounds; round++) {
    const body: Record<string, unknown> = {
      model: cfg.model,
      messages,
      tools: TOOL_SCHEMAS,
      tool_choice: 'auto',
      temperature: 0.2,
    };
    if (cfg.reasoningEffort) body.reasoning_effort = cfg.reasoningEffort;

    let res: Response;
    try {
      res = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(cfg.timeoutMs || 15_000),
      });
    } catch {
      return null;
    }
    if (!res.ok) return null;

    let data: {
      choices?: Array<{
        message?: {
          role?: 'assistant';
          content?: string | null;
          tool_calls?: ChatToolCall[];
        };
      }>;
    };
    try {
      data = (await res.json()) as typeof data;
    } catch {
      return null;
    }

    const msg = data.choices?.[0]?.message;
    if (!msg) return null;

    if (!msg.tool_calls || msg.tool_calls.length === 0) {
      const reply = (msg.content ?? '').trim();
      if (!reply) return null;
      return { reply, toolCalls, scan: lastScan };
    }

    messages.push({
      role: 'assistant',
      content: msg.content ?? null,
      tool_calls: msg.tool_calls,
    });

    for (const tc of msg.tool_calls) {
      const started = Date.now();
      let args: Record<string, unknown> = {};
      try {
        args = tc.function.arguments ? (JSON.parse(tc.function.arguments) as Record<string, unknown>) : {};
      } catch {
        args = {};
      }
      try {
        const result = await execTool(tc.function.name, args, deps);
        if (result.scan) lastScan = result.scan;
        toolCalls.push({
          name: tc.function.name,
          args,
          ok: true,
          durationMs: Date.now() - started,
          summary: result.summary,
        });
        messages.push({
          role: 'tool',
          tool_call_id: tc.id,
          content: JSON.stringify(result.output),
        });
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : String(err);
        toolCalls.push({
          name: tc.function.name,
          args,
          ok: false,
          durationMs: Date.now() - started,
          summary: errMsg,
        });
        messages.push({
          role: 'tool',
          tool_call_id: tc.id,
          content: JSON.stringify({ error: errMsg }),
        });
      }
    }
  }

  return {
    reply: toolCalls.length > 0
      ? `Completed ${toolCalls.length} tool call(s). Ask a follow-up for more detail.`
      : 'No response generated.',
    toolCalls,
    scan: lastScan,
  };
}
