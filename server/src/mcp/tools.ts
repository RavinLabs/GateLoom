import { scanUrlSecurityHeaders } from '../browser/browserScanner.js';
import { collectConfigFiles } from '../cli/commands/collect.js';
import { resolveProviderConfig } from '../config.js';
import { getGhToken } from '../github/ghCli.js';
import {
  commentOnPullRequest,
  createOsvBumpPullRequest,
  createRepoBranch,
  getPullRequestDiff,
  listRepoBranches,
  parseOwnerRepo,
  searchRepoCode,
} from '../github/githubPowerOps.js';
import { fetchGitHubRepoSnapshot } from '../github/github.js';
import { executeScanPipeline } from '../core/pipeline.js';
import { runOsvLockfileAudit } from '../scanner/supply-chain/osvAudit.js';
import { fetchGitHubRepoPosture, postureSnapshotToFindings } from '../scanner/posture/repoPosture.js';
import { collectSastSourceFiles } from '../cli/commands/collect.js';
import { analyzeDependencyReachability } from '../scanner/sast/reachability.js';
import { analyzeSupplyChainBehavior } from '../scanner/supply-chain/supplyChainBehavior.js';
import { runPolyglotSastScan } from '../scanner/sast/polyglotSast.js';
import { runCustomRulesScan } from '../scanner/sast/customRules.js';
import { analyzeCiRunnerHardening } from '../scanner/ci-containers/ciHardening.js';
import { inspectNpmTarball } from '../scanner/supply-chain/tarballInspector.js';
import { runPullRequestGate, type PrGateFailSeverity } from '../github/githubPrGate.js';
import { buildSarifReport } from '../scanner/posture/sarif.js';
import { runRuntimeSurfaceProbe } from '../scanner/posture/runtimeCspm.js';
import { scanContainerImage } from '../scanner/ci-containers/containerImageScan.js';
import { runAstSastScan } from '../scanner/sast/astSast.js';
import { RunStore } from '../core/store.js';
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
  {
    name: 'gateloom_github_get_pr_diff',
    description: 'Fetch the unified diff of a GitHub Pull Request.',
    inputSchema: { type: 'object', required: ['repoUrl', 'prNumber'], properties: { repoUrl: { type: 'string' }, prNumber: { type: 'number' }, githubToken: { type: 'string' } } },
  },
  {
    name: 'gateloom_github_comment_pr',
    description: 'Post a security review summary comment on a GitHub Pull Request.',
    inputSchema: { type: 'object', required: ['repoUrl', 'prNumber', 'body'], properties: { repoUrl: { type: 'string' }, prNumber: { type: 'number' }, body: { type: 'string' }, githubToken: { type: 'string' } } },
  },
  {
    name: 'gateloom_github_list_branches',
    description: 'List branches and protection status in a GitHub repository.',
    inputSchema: { type: 'object', required: ['repoUrl'], properties: { repoUrl: { type: 'string' }, githubToken: { type: 'string' } } },
  },
  {
    name: 'gateloom_github_create_branch',
    description: 'Create a new branch from a base branch in a GitHub repository.',
    inputSchema: { type: 'object', required: ['repoUrl', 'branchName'], properties: { repoUrl: { type: 'string' }, branchName: { type: 'string' }, fromBranch: { type: 'string' }, githubToken: { type: 'string' } } },
  },
  {
    name: 'gateloom_github_search_code',
    description: 'Search code inside a GitHub repository for risky patterns.',
    inputSchema: { type: 'object', required: ['repoUrl', 'query'], properties: { repoUrl: { type: 'string' }, query: { type: 'string' }, githubToken: { type: 'string' } } },
  },
  {
    name: 'gateloom_github_bump_cve_pr',
    description: 'Open a Dependabot-style single-package bump PR in package.json for an OSV-CVE fix.',
    inputSchema: { type: 'object', required: ['repoUrl', 'packageName', 'fixedVersion'], properties: { repoUrl: { type: 'string' }, packageName: { type: 'string' }, fixedVersion: { type: 'string' }, manifestPath: { type: 'string' }, githubToken: { type: 'string' } } },
  },
  {
    name: 'gateloom_runtime_probe',
    description: 'Run an agentless SSRF-safe live runtime surface probe (HTTP/TLS headers + accidental public exposure checks for /.env, /.git/HEAD, /actuator/env, /metrics, /debug/vars, /swagger.json).',
    inputSchema: { type: 'object', required: ['url'], properties: { url: { type: 'string' } } },
  },
  {
    name: 'gateloom_scan_image',
    description: 'Scan a container image for OS & layer CVEs via local Trivy CLI when installed, or static tag/digest/EOL checks otherwise.',
    inputSchema: { type: 'object', required: ['image'], properties: { image: { type: 'string' } } },
  },
  {
    name: 'gateloom_ast_sast',
    description: 'Run real TypeScript Compiler AST + taint analysis (SQLi, CMDi, path traversal, SSRF, eval/Function) on a GitHub repo or local path.',
    inputSchema: {
      type: 'object',
      properties: {
        repoUrl: { type: 'string' },
        path: { type: 'string' },
        githubToken: { type: 'string' },
      },
    },
  },
  {
    name: 'gateloom_github_pr_gate',
    description: 'Run GateLoom native PR Gate: scans PR, separates PR-introduced vs pre-existing findings, posts GitHub Check Run with inline annotations and updates sticky PR comment (supports dryRun).',
    inputSchema: {
      type: 'object',
      required: ['repoUrl', 'prNumber'],
      properties: {
        repoUrl: { type: 'string' },
        prNumber: { type: 'number' },
        failOn: { type: 'string', enum: ['critical', 'high', 'medium', 'low'] },
        dryRun: { type: 'boolean' },
        githubToken: { type: 'string' },
      },
    },
  },
  {
    name: 'gateloom_reachability_audit',
    description: 'Trace whether OSV-CVE vulnerable packages are actually imported and called in JS/TS/Python/Go source files (AST-based reachability: reachable, imported, unreachable, unknown).',
    inputSchema: {
      type: 'object',
      properties: {
        repoUrl: { type: 'string' },
        path: { type: 'string' },
        githubToken: { type: 'string' },
      },
    },
  },
  {
    name: 'gateloom_supply_chain_behavior',
    description: 'Pre-advisory supply-chain behavioral analysis: typosquats (npm/PyPI), suspicious install scripts, untrusted sources, obfuscation, and credential exfiltration combos.',
    inputSchema: {
      type: 'object',
      properties: {
        repoUrl: { type: 'string' },
        path: { type: 'string' },
        githubToken: { type: 'string' },
      },
    },
  },
  {
    name: 'gateloom_polyglot_sast',
    description: 'Multi-language SAST across TS/JS (TypeScript AST taint), Python, Go, Java, Rust, and C/C++.',
    inputSchema: {
      type: 'object',
      properties: {
        repoUrl: { type: 'string' },
        path: { type: 'string' },
        githubToken: { type: 'string' },
      },
    },
  },
  {
    name: 'gateloom_custom_rules',
    description: 'Run custom organization policy rules from .gateloom/rules.yml (or inline rulesYaml) across a GitHub repo or local workspace.',
    inputSchema: {
      type: 'object',
      properties: {
        repoUrl: { type: 'string' },
        path: { type: 'string' },
        rulesYaml: { type: 'string' },
        githubToken: { type: 'string' },
      },
    },
  },
  {
    name: 'gateloom_ci_harden',
    description: 'Audit GitHub Actions workflows for egress/tampering posture and generate a ready-to-deploy Harden-Runner policy snippet.',
    inputSchema: {
      type: 'object',
      properties: {
        repoUrl: { type: 'string' },
        path: { type: 'string' },
        githubToken: { type: 'string' },
      },
    },
  },
  {
    name: 'gateloom_inspect_tarball',
    description: 'Fetch a public npm package tarball from registry.npmjs.org in memory (zero execution) and run pre-advisory supply-chain behavioral analysis.',
    inputSchema: {
      type: 'object',
      required: ['packageName'],
      properties: {
        packageName: { type: 'string' },
        version: { type: 'string' },
      },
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
async function runAndStore(sourceRef: string, inputs: ScannedFileInput[], sessionId?: string, tenantId = 'default'): Promise<Record<string, unknown>> {
  const run = await executeScanPipeline('paste', sourceRef, inputs, resolveProviderConfig(), { sessionId });
  store.save(run, tenantId);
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
export async function callTool(name: string, rawArgs: unknown, tenantId = 'default'): Promise<unknown> {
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
      store.save(run, tenantId);
      return summarizeRun(run);
    }
    case 'gateloom_scan_local': {
      const target = argString(args, 'path');
      const inputs = await collectConfigFiles(target);
      return runAndStore(`local:${target}`, inputs, sessionArg(args), tenantId);
    }
    case 'gateloom_list_scans':
      return store.list(tenantId);
    case 'gateloom_get_scan': {
      const scanId = argString(args, 'scanId');
      const run = store.get(scanId, tenantId);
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
      const run = store.get(scanId, tenantId);
      if (!run) throw new Error(`Scan not found: ${scanId}`);
      return buildSarifReport(run);
    }
    case 'gateloom_explain': {
      const rawId = args.id ?? args.ruleId ?? args.rule ?? args.code;
      if (typeof rawId !== 'string' || rawId.trim().length === 0) {
        throw new Error('Tool argument "id" (or alias "ruleId" / "rule" / "code") must be a non-empty string.');
      }
      const targetId = rawId.trim().toUpperCase();
      const latest = store.list(tenantId)[0];
      const run = latest ? store.get(latest.id, tenantId) : null;
      if (!run) throw new Error('No scans stored yet.');
      const chain = run.chains.find((c) => c.chainId.toUpperCase() === targetId);
      if (chain) return chain;
      const matches = run.findings.filter((f) => f.ruleId.toUpperCase() === targetId);
      if (matches.length > 0) return { ruleId: targetId, matches };
      throw new Error(`No chain or rule "${targetId}" found in latest scan ${run.id}.`);
    }
    case 'gateloom_supply_chain_behavior': {
      const repoUrl = typeof args.repoUrl === 'string' && args.repoUrl.trim() ? args.repoUrl.trim() : '';
      const localPath = typeof args.path === 'string' && args.path.trim() ? args.path.trim() : '';
      let files;
      if (repoUrl) {
        const token = (typeof args.githubToken === 'string' && args.githubToken) || process.env.GITHUB_TOKEN || getGhToken() || undefined;
        files = (await fetchGitHubRepoSnapshot(repoUrl, token)).files;
      } else if (localPath) {
        const manifests = await collectConfigFiles(localPath).catch(() => []);
        const sources = await collectSastSourceFiles(localPath).catch(() => []);
        files = [...manifests, ...sources];
      } else {
        throw new Error('Provide repoUrl or path.');
      }
      return analyzeSupplyChainBehavior(files);
    }
    case 'gateloom_custom_rules': {
      const repoUrl = typeof args.repoUrl === 'string' && args.repoUrl.trim() ? args.repoUrl.trim() : '';
      const localPath = typeof args.path === 'string' && args.path.trim() ? args.path.trim() : '';
      const rulesYaml = typeof args.rulesYaml === 'string' && args.rulesYaml.trim() ? args.rulesYaml : undefined;
      let files;
      if (repoUrl) {
        const token = (typeof args.githubToken === 'string' && args.githubToken) || process.env.GITHUB_TOKEN || getGhToken() || undefined;
        files = (await fetchGitHubRepoSnapshot(repoUrl, token)).files;
      } else if (localPath) {
        const manifests = await collectConfigFiles(localPath).catch(() => []);
        const sources = await collectSastSourceFiles(localPath).catch(() => []);
        files = [...manifests, ...sources];
      } else {
        throw new Error('Provide repoUrl or path.');
      }
      return runCustomRulesScan(files, rulesYaml);
    }
    case 'gateloom_inspect_tarball': {
      const packageName = argString(args, 'packageName');
      const version = typeof args.version === 'string' && args.version.trim() ? args.version.trim() : 'latest';
      return inspectNpmTarball(packageName, version);
    }
    case 'gateloom_ci_harden': {
      const repoUrl = typeof args.repoUrl === 'string' && args.repoUrl.trim() ? args.repoUrl.trim() : '';
      const localPath = typeof args.path === 'string' && args.path.trim() ? args.path.trim() : '';
      let files;
      if (repoUrl) {
        const token = (typeof args.githubToken === 'string' && args.githubToken) || process.env.GITHUB_TOKEN || getGhToken() || undefined;
        files = (await fetchGitHubRepoSnapshot(repoUrl, token)).files;
      } else if (localPath) {
        files = await collectConfigFiles(localPath);
      } else {
        throw new Error('Provide repoUrl or path.');
      }
      return analyzeCiRunnerHardening(files);
    }
    case 'gateloom_polyglot_sast': {
      const repoUrl = typeof args.repoUrl === 'string' && args.repoUrl.trim() ? args.repoUrl.trim() : '';
      const localPath = typeof args.path === 'string' && args.path.trim() ? args.path.trim() : '';
      let files;
      if (repoUrl) {
        const token = (typeof args.githubToken === 'string' && args.githubToken) || process.env.GITHUB_TOKEN || getGhToken() || undefined;
        files = (await fetchGitHubRepoSnapshot(repoUrl, token)).files;
      } else if (localPath) {
        files = await collectSastSourceFiles(localPath);
      } else {
        throw new Error('Provide repoUrl or path.');
      }
      return runPolyglotSastScan(files);
    }
    case 'gateloom_reachability_audit': {
      const repoUrl = typeof args.repoUrl === 'string' && args.repoUrl.trim() ? args.repoUrl.trim() : '';
      const localPath = typeof args.path === 'string' && args.path.trim() ? args.path.trim() : '';
      let lockFiles;
      let sourceFiles;
      if (repoUrl) {
        const token = (typeof args.githubToken === 'string' && args.githubToken) || process.env.GITHUB_TOKEN || getGhToken() || undefined;
        const snapshot = await fetchGitHubRepoSnapshot(repoUrl, token);
        lockFiles = snapshot.files;
        sourceFiles = snapshot.files;
      } else if (localPath) {
        lockFiles = await collectConfigFiles(localPath);
        sourceFiles = await collectSastSourceFiles(localPath).catch(() => []);
      } else {
        throw new Error('Provide repoUrl or path.');
      }
      const osv = await runOsvLockfileAudit(lockFiles);
      return analyzeDependencyReachability(sourceFiles, osv.findings);
    }
    case 'gateloom_github_pr_gate': {
      const { owner, repo } = parseOwnerRepo(argString(args, 'repoUrl'));
      const token = (typeof args.githubToken === 'string' && args.githubToken) || process.env.GITHUB_TOKEN || getGhToken();
      if (!token) throw new Error('GitHub token required (GITHUB_TOKEN env or `gh auth login`).');
      const failOnRaw = typeof args.failOn === 'string' ? args.failOn.toLowerCase() : 'high';
      const failOn: PrGateFailSeverity = (['critical', 'high', 'medium', 'low'].includes(failOnRaw) ? failOnRaw : 'high') as PrGateFailSeverity;
      return runPullRequestGate({
        owner,
        repo,
        prNumber: Number(args.prNumber),
        token,
        failOn,
        dryRun: Boolean(args.dryRun),
      });
    }
    case 'gateloom_github_get_pr_diff': {
      const { owner, repo } = parseOwnerRepo(argString(args, 'repoUrl'));
      const token = (typeof args.githubToken === 'string' && args.githubToken) || process.env.GITHUB_TOKEN || getGhToken();
      if (!token) throw new Error('GitHub token required (GITHUB_TOKEN env or `gh auth login`).');
      return getPullRequestDiff(owner, repo, Number(args.prNumber), token);
    }
    case 'gateloom_github_comment_pr': {
      const { owner, repo } = parseOwnerRepo(argString(args, 'repoUrl'));
      const token = (typeof args.githubToken === 'string' && args.githubToken) || process.env.GITHUB_TOKEN || getGhToken();
      if (!token) throw new Error('GitHub token required (GITHUB_TOKEN env or `gh auth login`).');
      return commentOnPullRequest(owner, repo, Number(args.prNumber), argString(args, 'body'), token);
    }
    case 'gateloom_github_list_branches': {
      const { owner, repo } = parseOwnerRepo(argString(args, 'repoUrl'));
      const token = (typeof args.githubToken === 'string' && args.githubToken) || process.env.GITHUB_TOKEN || getGhToken();
      if (!token) throw new Error('GitHub token required (GITHUB_TOKEN env or `gh auth login`).');
      return listRepoBranches(owner, repo, token);
    }
    case 'gateloom_github_create_branch': {
      const { owner, repo } = parseOwnerRepo(argString(args, 'repoUrl'));
      const token = (typeof args.githubToken === 'string' && args.githubToken) || process.env.GITHUB_TOKEN || getGhToken();
      if (!token) throw new Error('GitHub token required (GITHUB_TOKEN env or `gh auth login`).');
      const fromBranch = typeof args.fromBranch === 'string' && args.fromBranch.trim() ? args.fromBranch.trim() : 'main';
      return createRepoBranch(owner, repo, argString(args, 'branchName'), fromBranch, token);
    }
    case 'gateloom_github_search_code': {
      const { owner, repo } = parseOwnerRepo(argString(args, 'repoUrl'));
      const token = (typeof args.githubToken === 'string' && args.githubToken) || process.env.GITHUB_TOKEN || getGhToken();
      if (!token) throw new Error('GitHub token required (GITHUB_TOKEN env or `gh auth login`).');
      return searchRepoCode(owner, repo, argString(args, 'query'), token);
    }
    case 'gateloom_github_bump_cve_pr': {
      const { owner, repo } = parseOwnerRepo(argString(args, 'repoUrl'));
      const token = (typeof args.githubToken === 'string' && args.githubToken) || process.env.GITHUB_TOKEN || getGhToken();
      if (!token) throw new Error('GitHub token required (GITHUB_TOKEN env or `gh auth login`).');
      const manifestPath = typeof args.manifestPath === 'string' && args.manifestPath.trim() ? args.manifestPath.trim() : 'package.json';
      return createOsvBumpPullRequest(owner, repo, argString(args, 'packageName'), argString(args, 'fixedVersion'), token, manifestPath);
    }
    case 'gateloom_runtime_probe': {
      return runRuntimeSurfaceProbe(argString(args, 'url'));
    }
    case 'gateloom_scan_image': {
      return scanContainerImage(argString(args, 'image'));
    }
    case 'gateloom_ast_sast': {
      const repoUrl = typeof args.repoUrl === 'string' ? args.repoUrl.trim() : '';
      const localPath = typeof args.path === 'string' ? args.path.trim() : '';
      const token = (typeof args.githubToken === 'string' && args.githubToken) || process.env.GITHUB_TOKEN || getGhToken() || undefined;
      const inputs = repoUrl
        ? (await fetchGitHubRepoSnapshot(repoUrl, token)).files
        : localPath
          ? await collectConfigFiles(localPath)
          : (() => {
              throw new Error('Provide repoUrl or path.');
            })();
      const findings = runAstSastScan(inputs);
      return { target: repoUrl || localPath, filesScanned: inputs.length, findingsCount: findings.length, findings };
    }
    default:
      throw new Error(`Unknown tool "${name}".`);
  }
}
