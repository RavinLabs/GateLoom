import { collectConfigFiles } from '../cli/commands/collect.js';
import type { ProviderConfig } from '../config.js';
import { fetchGitHubConfigs } from '../github/github.js';
import { getGhStatus, getGhToken, listGhRepos, startGhLogin } from '../github/ghCli.js';
import { getGitHubAppConfig } from '../github/githubApp.js';
import { dispatchWorkflow, listPullRequests, listWorkflowRuns, rerunWorkflowRun } from '../github/githubOpsApi.js';
import { executeScanPipeline } from '../core/pipeline.js';
import { resolveProvider } from '../providers/index.js';
import { RunStore } from '../core/store.js';
import type { ScanRun } from '../types.js';
import { runComposerAgentLoop, type ComposerToolCallRecord } from './agentLoop.js';
import { parseComposerIntent, type ComposerIntent } from './parse.js';
export interface ComposerResponse {
  sessionId?: string;
  conversationId?: string;
  reply: string;
  intent: ComposerIntent;
  scan?: ScanRun;
  downloadUrl?: string;
  toolCalls?: ComposerToolCallRecord[];
}
const HELP_TEXT = [
  'I operate GateLoom for you. Try:',
  '- "scan https://github.com/owner/repo" — scan a real GitHub repo',
  '- "scan /path/to/your/repo" — scan a local workspace (needs a local server with GATELOOM_ALLOW_LOCAL_PATHS=1, or use CLI/MCP locally)',
  '- "show last scan" / "what did you find" — latest results',
  '- "explain CF-001" — why a cross-file chain matters',
  '- "history" — list previous scans',
  '- "export diff" — download the verified patch for the last scan',
  '- "connect github" — native gh login/status and your repos',
  '- "list prs in owner/repo" — read open pull requests',
  '- "show actions in owner/repo" — inspect recent GitHub Actions runs',
  '- "rerun action <runId> in owner/repo" — re-run a workflow run',
  '- "trigger workflow <file.yml> in owner/repo" — dispatch a workflow',
  '- "doctor" — runtime, provider and GitHub CLI status',
].join('\n');
function summarizeText(run: ScanRun): string {
  const s = run.summary;
  const lines = [
    `Scan ${run.id} (${run.sourceRef}) — ${s.totalFiles} file(s), ${s.totalFindings} finding(s), ${s.crossFileChains} cross-file chain(s), ${s.fixedVerified} fixed+verified, ${s.manualReview} manual review. Audit chain: ${run.auditChainValid ? 'VALID' : 'BROKEN'}.`,
  ];
  for (const chain of run.chains) {
    lines.push(`- ${chain.chainId} [${chain.status}] ${chain.title}`);
  }
  const open = run.findings.filter((f) => f.status === 'open');
  for (const f of open.slice(0, 8)) {
    lines.push(`- OPEN ${f.ruleId} (${f.severity}) ${f.filePath}:${f.line} — ${f.title}`);
  }
  if (open.length > 8) lines.push(`- ...and ${open.length - 8} more open finding(s). Open the Findings view for all.`);
  return lines.join('\n');
}
export interface ComposerDeps {
  store: RunStore;
  providerConfig: ProviderConfig;
  sessionId?: string;
  tenantId?: string;
  maxRuns?: number;
}
/** Executes one composer message against GateLoom and returns a human reply + any resulting scan. */
export async function executeComposerMessage(
  message: string,
  deps: ComposerDeps,
  options?: { githubToken?: string; localPathsAllowed?: boolean }
): Promise<ComposerResponse> {
  const provider = resolveProvider(deps.providerConfig, 'advisor');
  const intent = await parseComposerIntent(message, provider.name === 'deterministic' ? undefined : provider);
  const store = deps.store;
  switch (intent.kind) {
    case 'help':
      return { reply: HELP_TEXT, intent };
    case 'github_connect': {
      if (process.env.GATELOOM_REQUIRE_AUTH === '1') {
        const ghApp = getGitHubAppConfig();
        return {
          reply: ghApp.configured
            ? `Host gh CLI login is disabled in SaaS mode. Connect your repositories via the GateLoom GitHub App (${ghApp.slug}) in Settings → Profile & General.`
            : 'Host gh CLI login is disabled in SaaS mode. Sign in with GitHub in the login screen.',
          intent,
        };
      }
      const gh = getGhStatus();
      if (!gh.available) {
        return { reply: `${gh.detail}\nAlternative: connect via the GateLoom GitHub App in Settings → Profile & General.`, intent };
      }
      if (gh.authenticated) {
        const { repos } = listGhRepos(5);
        const list = repos.length > 0 ? `\nYour top repos: ${repos.map((r) => r.fullName).join(', ')}` : '';
        return { reply: `GitHub connected natively via gh as @${gh.login ?? 'user'} (${gh.host ?? 'github.com'}). Say "scan my workspace" or pick a repo in the sidebar.${list}`, intent };
      }
      const login = await startGhLogin();
      return {
        reply: [
          'Starting native GitHub CLI login…',
          login.detail,
          login.url ? `Open: ${login.url}` : '',
          login.code ? `Enter code: ${login.code}` : '',
          'After approving in your browser, say "connect github" again (or check Settings → GitHub Connection).',
        ].filter(Boolean).join('\n'),
        intent,
      };
    }
    case 'list_prs': {
      const token = options?.githubToken || getGhToken();
      if (!token) {
        return { reply: 'Connect GitHub first (Settings → Integrations or `gh auth login`).', intent };
      }
      const repoRef = intent.repoUrl ?? listGhRepos(1).repos[0]?.fullName;
      if (!repoRef) {
        return { reply: 'Specify a repo like: "list prs in owner/repo"', intent };
      }
      const pulls = await listPullRequests(token, repoRef, 'open', 15);
      if (pulls.length === 0) {
        return { reply: `No open pull requests in ${repoRef}.`, intent };
      }
      return {
        reply: [
          `Open pull requests in ${repoRef} (${pulls.length}):`,
          ...pulls.map((p) => `- #${p.number} [${p.draft ? 'draft' : p.state}] ${p.title} (${p.headRef} → ${p.baseRef}) by @${p.user}`),
        ].join('\n'),
        intent,
      };
    }
    case 'list_actions': {
      const token = options?.githubToken || getGhToken();
      if (!token) {
        return { reply: 'Connect GitHub first (Settings → Integrations or `gh auth login`).', intent };
      }
      const repoRef = intent.repoUrl ?? listGhRepos(1).repos[0]?.fullName;
      if (!repoRef) {
        return { reply: 'Specify a repo like: "show actions in owner/repo"', intent };
      }
      const runs = await listWorkflowRuns(token, repoRef, 10);
      if (runs.length === 0) {
        return { reply: `No workflow runs found in ${repoRef}.`, intent };
      }
      return {
        reply: [
          `Recent GitHub Actions runs in ${repoRef} (${runs.length}):`,
          ...runs.map((r) => `- ${r.id} · ${r.name} [${r.conclusion ?? r.status}] (${r.headBranch}, ${r.event})`),
        ].join('\n'),
        intent,
      };
    }
    case 'rerun_action': {
      const token = options?.githubToken || getGhToken();
      if (!token) return { reply: 'Connect GitHub first (requires actions:write scope).', intent };
      if (!intent.repoUrl || !intent.query) {
        return { reply: 'Usage: "rerun action <runId> in owner/repo"', intent };
      }
      await rerunWorkflowRun(token, intent.repoUrl, Number(intent.query));
      return { reply: `Triggered re-run for workflow run ${intent.query} in ${intent.repoUrl}.`, intent };
    }
    case 'dispatch_workflow': {
      const token = options?.githubToken || getGhToken();
      if (!token) return { reply: 'Connect GitHub first (requires actions:write scope).', intent };
      if (!intent.repoUrl || !intent.query) {
        return { reply: 'Usage: "trigger workflow ci.yml in owner/repo"', intent };
      }
      await dispatchWorkflow(token, intent.repoUrl, intent.query, 'main');
      return { reply: `Dispatched workflow ${intent.query} on main in ${intent.repoUrl}.`, intent };
    }
    case 'doctor': {
      const ghApp = getGitHubAppConfig();
      const ghAppLine = ghApp.configured
        ? `GitHub App: configured (${ghApp.slug})`
        : 'GitHub App: not configured';
      return {
        reply: [
          `Node ${process.version} · ${process.platform}/${process.arch}`,
          `LLM: ${deps.providerConfig.mode} (${deps.providerConfig.mode === 'live_llm' ? deps.providerConfig.model : 'deterministic fallback'})`,
          ghAppLine,
        ].join('\n'),
        intent,
      };
    }
    case 'history': {
      const items = store.list(deps.tenantId).slice(0, 10);
      if (items.length === 0) return { reply: 'No scans stored yet. Ask me to scan a repo or a local path.', intent };
      return {
        reply:
          'Recent scans:\n' +
          items.map((s) => `- ${s.id} · ${s.sourceRef} · ${s.summary.totalFindings} finding(s), ${s.summary.fixedVerified} fixed`).join('\n'),
        intent,
      };
    }
    case 'show_scan': {
      const run = intent.scanId ? store.get(intent.scanId, deps.tenantId) : store.list(deps.tenantId)[0] && store.get(store.list(deps.tenantId)[0].id, deps.tenantId);
      if (!run) return { reply: 'No such scan stored. Say "history" to list scan ids.', intent };
      return { reply: summarizeText(run), intent, scan: run };
    }
    case 'status': {
      const latest = store.list(deps.tenantId)[0] && store.get(store.list(deps.tenantId)[0].id, deps.tenantId);
      if (!latest) return { reply: 'No scans yet. Give me a GitHub repo URL or a local path to scan.', intent };
      return { reply: summarizeText(latest), intent, scan: latest };
    }
    case 'explain': {
      const latestId = store.list(deps.tenantId)[0]?.id;
      const run = latestId ? store.get(latestId, deps.tenantId) : undefined;
      if (!run) return { reply: 'Run a scan first, then I can explain its findings and chains.', intent };
      const q = (intent.query ?? '').toUpperCase();
      const chain = run.chains.find((c) => c.chainId === q);
      if (chain) {
        return {
          reply: `${chain.chainId} — ${chain.title}\nStatus: ${chain.status} (severity ${chain.severity})\n${chain.whyCrossFileMatters}\n${chain.explanation}`,
          intent,
          scan: run,
        };
      }
      const finding = run.findings.find((f) => f.ruleId === q);
      if (finding) {
        return {
          reply: `${finding.ruleId} — ${finding.title}\n${finding.filePath}:${finding.line} · severity ${finding.severity} · status ${finding.status}\n${finding.description}\nFix: ${finding.remediationHint}`,
          intent,
          scan: run,
        };
      }
      return {
        reply: q
          ? `No ${q} in the last scan. Latest scan ${run.id} has ${run.summary.totalFindings} finding(s) and ${run.summary.crossFileChains} chain(s).`
          : `Latest scan ${run.id}: ${run.chains.map((c) => c.chainId).join(', ') || 'no chains'}; rules seen: ${[...new Set(run.findings.map((f) => f.ruleId))].join(', ') || 'none'}. Ask "explain CF-001" or a rule id like GH-002.`,
        intent,
        scan: run,
      };
    }
    case 'export': {
      const run = intent.scanId ? store.get(intent.scanId, deps.tenantId) : store.list(deps.tenantId)[0] && store.get(store.list(deps.tenantId)[0].id, deps.tenantId);
      if (!run) return { reply: 'No scan available to export yet. Run a scan first.', intent };
      const kind = intent.exportKind ?? 'diff';
      return {
        reply: `Export ready for scan ${run.id}: ${kind === 'diff' ? 'verified git diff' : 'SHA-256 audit receipt'}. Use the download in the Diff/Audit views, or the CLI: gateloom export ${kind} ${run.id} -o file`,
        intent,
        scan: run,
        downloadUrl: `/api/scans/${run.id}/${kind}`,
      };
    }
    case 'scan_repo': {
      if (!intent.repoUrl) {
        return { reply: 'Which repo should I scan? Paste a URL like https://github.com/owner/repo, or pick one in the workspace sidebar.', intent };
      }
      const inputs = await fetchGitHubConfigs(intent.repoUrl, options?.githubToken);
      const run = await executeScanPipeline('github', intent.repoUrl, inputs, deps.providerConfig, { sessionId: deps.sessionId });
      store.save(run, deps.tenantId, deps.maxRuns);
      return { reply: summarizeText(run), intent, scan: run };
    }
    case 'scan_local': {
      if (!intent.localPath) {
        return { reply: 'Which local workspace? Give me a path (e.g. /home/you/project or C:\\Users\\you\\project), or pick one in the sidebar.', intent };
      }
      if (!options?.localPathsAllowed) {
        return {
          reply:
            `Local scanning is disabled on this server. To scan ${intent.localPath} here, run the server on your machine with GATELOOM_ALLOW_LOCAL_PATHS=1 — or use the CLI (\`gateloom scan ${intent.localPath}\`) or MCP server locally, which read your disk directly.`,
          intent,
        };
      }
      const inputs = await collectConfigFiles(intent.localPath);
      const run = await executeScanPipeline('local', `local:${intent.localPath}`, inputs, deps.providerConfig, { sessionId: deps.sessionId });
      store.save(run, deps.tenantId, deps.maxRuns);
      return { reply: summarizeText(run), intent, scan: run };
    }
    default: {
      // When a live LLM provider is configured, run the real tool-calling agent loop
      // so natural chat and multi-step requests invoke real GateLoom tools end-to-end.
      if (deps.providerConfig.mode === 'live_llm') {
        let llmErr: { status?: number; model: string; detail: string } | null = null;
        const agent = await runComposerAgentLoop(message, {
          store,
          providerConfig: deps.providerConfig,
          sessionId: deps.sessionId,
          githubToken: options?.githubToken,
          localPathsAllowed: options?.localPathsAllowed,
          onError: (err) => {
            llmErr = err;
          },
        });
        if (agent) {
          return {
            reply: agent.reply,
            intent: { kind: agent.scan ? 'scan_repo' : 'status', via: 'llm' },
            scan: agent.scan,
            toolCalls: agent.toolCalls,
          };
        }
        const e = llmErr as { status?: number; model: string; detail: string } | null;
        const errCode = e?.status ? `HTTP ${e.status} · ` : '';
        const modelInfo = e?.model ?? deps.providerConfig.model;
        const detail = e?.detail || 'No response body returned by the provider.';
        return {
          reply: `LLM request failed (${errCode}model \`${modelInfo}\`): ${detail}\nCheck Settings → Providers (base URL, API key, and model).`,
          intent,
        };
      }
      if (/^(hi|hello|hey|yo|sup|good\s+(morning|afternoon|evening)|greetings)[!.,\s]*$/i.test(message.trim())) {
        return {
          reply: 'Ready. Connect an LLM provider in Settings → Providers for natural chat & autonomous tool-calling, or run a command directly (e.g. `scan https://github.com/owner/repo`, `history`, `doctor`, or `help`).',
          intent,
        };
      }
      return {
        reply: 'No LLM provider is configured yet, so natural conversation and autonomous tool-calling are unavailable. Add an API key in Settings → Providers, or type `help` for direct GateLoom commands.',
        intent,
      };
    }
  }
}
