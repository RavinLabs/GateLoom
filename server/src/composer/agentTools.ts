import { exec, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { collectConfigFiles, collectSastSourceFiles } from '../cli/commands/collect.js';
import { analyzeDependencyReachability } from '../scanner/sast/reachability.js';
import { analyzeSupplyChainBehavior } from '../scanner/supply-chain/supplyChainBehavior.js';
import { runPolyglotSastScan } from '../scanner/sast/polyglotSast.js';
import { runCustomRulesScan } from '../scanner/sast/customRules.js';
import { analyzeCiRunnerHardening } from '../scanner/ci-containers/ciHardening.js';
import { inspectNpmTarball } from '../scanner/supply-chain/tarballInspector.js';
import type { ProviderConfig } from '../config.js';
import { getGhToken } from '../github/ghCli.js';
import { scanUrlWithOptionalPlaywright, validatePublicHttpUrl } from '../browser/browserScanner.js';
import {
  capturePublicPageScreenshot,
  crawlPublicSite,
  extractPublicPageText,
  fetchCleanWebPage,
  inspectPublicPageDom,
  runPlaywrightInteractions,
  searchPublicWeb,
  type BrowserActionStep,
} from '../browser/browserActions.js';
import { runPullRequestGate, type PrGateFailSeverity } from '../github/githubPrGate.js';
import { broadcastEvent } from '../core/events.js';
import { isLevel2BrowserEnabled } from '../routes/browser.js';
import {
  createGitHubPullRequestFromPatches,
  fetchGitHubRepoFilePayload,
  getGitHubAppConfig,
  getInstallationAccessToken,
  isSecretRepoPath,
  listInstallationRepos,
} from '../github/githubApp.js';
import { fetchGitHubRepoSnapshot } from '../github/github.js';
import {
  commentOnPullRequest,
  commitRepoFile,
  createOsvBumpPullRequest,
  createRepoBranch,
  getPullRequestDiff,
  listRepoBranches,
  parseOwnerRepo,
  searchRepoCode,
} from '../github/githubPowerOps.js';
import { runOsvLockfileAudit } from '../scanner/supply-chain/osvAudit.js';
import { fetchGitHubRepoPosture, postureSnapshotToFindings } from '../scanner/posture/repoPosture.js';
import { buildSarifReport } from '../scanner/posture/sarif.js';
import { runRuntimeSurfaceProbe } from '../scanner/posture/runtimeCspm.js';
import { scanContainerImage } from '../scanner/ci-containers/containerImageScan.js';
import { runAstSastScan } from '../scanner/sast/astSast.js';
import { dispatchWorkflow, listPullRequests, listWorkflowRuns, rerunWorkflowRun } from '../github/githubOpsApi.js';
import { executeScanPipeline } from '../core/pipeline.js';
import { ComposerSessionsDb } from '../core/composerSessionsDb.js';
import type { RunStore } from '../core/store.js';
import { computeComposerFileChange, type ComposerFileChange } from './fileDiff.js';

const chatSessionsDb = new ComposerSessionsDb();
import type { ScanRun } from '../types.js';

const execAsync = promisify(exec);
const SECRET_FILE_RE = /(^|[\\/])(\.env(\..*)?|.*\.pem|.*\.key|id_rsa|id_ed25519|credentials\.json)$/i;
const MAX_IO_BYTES = 120_000;
const MAX_CMD_OUT = 24_000;

export interface WorkspaceContext {
  mode: 'github' | 'local';
  localPath?: string;
  linkedRepo?: string;
  branch?: string;
  dirty?: boolean;
}

export interface AgentToolDeps {
  store: RunStore;
  providerConfig: ProviderConfig;
  sessionId?: string;
  githubToken?: string;
  githubInstallationId?: string;
  tenantId?: string;
  localPathsAllowed?: boolean;
  workspaceContext?: WorkspaceContext;
  signal?: AbortSignal;
  onOutput?: (chunk: string) => void;
}

/**
 * Single source of truth for resolving a GitHub access token across ALL Composer tools.
 * Prefers a short-lived, auto-refreshing GitHub App installation token (`deps.githubInstallationId`),
 * falling back cleanly to an explicit `deps.githubToken` or local `gh` CLI session token.
 */
export async function resolveGitHubToken(
  deps: Pick<AgentToolDeps, 'githubInstallationId' | 'githubToken'>,
  opts?: { required?: boolean; message?: string },
): Promise<string | undefined> {
  if (deps.githubInstallationId) {
    try {
      const minted = await getInstallationAccessToken(deps.githubInstallationId);
      if (minted) return minted;
    } catch (err) {
      const fallback = deps.githubToken || getGhToken() || undefined;
      if (fallback) return fallback;
      if (opts?.required) throw err;
      return undefined;
    }
  }
  const token = deps.githubToken || getGhToken() || undefined;
  if (!token && opts?.required) {
    throw new Error(opts.message ?? 'Connect the GateLoom GitHub App or run `gh auth login` first.');
  }
  return token;
}

function resolveScopedRepo(rawRepo: unknown, deps: AgentToolDeps): string {
  const requested = typeof rawRepo === 'string' ? rawRepo.trim() : '';
  const linked = deps.workspaceContext?.linkedRepo?.trim();
  if (!requested) {
    if (linked) return linked;
    throw new Error('Missing repo (expected "owner/repo").');
  }
  if (linked && requested.toLowerCase() !== linked.toLowerCase()) {
    throw new Error(`Refusing to target "${requested}" while active workspace is linked to "${linked}". Switch repos or mode first.`);
  }
  return requested;
}

export const AGENT_TOOL_SCHEMAS = [
  {
    type: 'function',
    function: {
      name: 'gateloom_scan_repo',
      description: 'Scan a GitHub repository URL for cross-file CI/CD and container risks.',
      parameters: { type: 'object', required: ['repoUrl'], properties: { repoUrl: { type: 'string', description: 'https://github.com/owner/repo' } } },
    },
  },
  {
    type: 'function',
    function: {
      name: 'gateloom_scan_local',
      description: 'Scan a local directory for Dockerfile, compose, and workflow risks (requires GATELOOM_ALLOW_LOCAL_PATHS=1).',
      parameters: { type: 'object', required: ['path'], properties: { path: { type: 'string' } } },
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
      description: 'Get summary, findings, chains, and audit status for a scan ID or latest scan.',
      parameters: { type: 'object', properties: { scanId: { type: 'string' } } },
    },
  },
  {
    type: 'function',
    function: {
      name: 'gateloom_explain',
      description:
        'Explain a cross-file chain (CF-001..CF-008) or rule ID (GH-*, DF-*, DC-*, K8S-*, IAC-*, SRV-*, PKG-*, OSV-CVE, APP-*, SEC-*, GOV-*, CI-*) from the latest scan.',
      parameters: { type: 'object', required: ['id'], properties: { id: { type: 'string' } } },
    },
  },
  {
    type: 'function',
    function: {
      name: 'gateloom_doctor',
      description: 'Inspect Node runtime, LLM provider mode/model, and native GitHub CLI status.',
      parameters: { type: 'object', properties: {} },
    },
  },
  {
    type: 'function',
    function: {
      name: 'gateloom_list_prs',
      description: 'List open pull requests in a GitHub repository.',
      parameters: { type: 'object', required: ['repo'], properties: { repo: { type: 'string', description: 'owner/repo' } } },
    },
  },
  {
    type: 'function',
    function: {
      name: 'gateloom_list_actions',
      description: 'List recent GitHub Actions workflow runs in a repository.',
      parameters: { type: 'object', required: ['repo'], properties: { repo: { type: 'string', description: 'owner/repo' } } },
    },
  },
  {
    type: 'function',
    function: {
      name: 'gateloom_rerun_action',
      description: 'Trigger a re-run of a GitHub Actions workflow run ID.',
      parameters: { type: 'object', required: ['repo', 'runId'], properties: { repo: { type: 'string' }, runId: { type: 'number' } } },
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
        properties: { repo: { type: 'string' }, workflow: { type: 'string' }, ref: { type: 'string' } },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'gateloom_github_list_repos',
      description: 'List repositories accessible via the connected GateLoom GitHub App (zero PATs).',
      parameters: { type: 'object', properties: {} },
    },
  },
  {
    type: 'function',
    function: {
      name: 'gateloom_list_chat_sessions',
      description: 'List this user\'s other Composer chat sessions (title, sessionId, messageCount, updatedAt) so you can cross-reference prior work.',
      parameters: { type: 'object', properties: {} },
    },
  },
  {
    type: 'function',
    function: {
      name: 'gateloom_read_chat_session',
      description: 'Read messages from another Composer chat session belonging to this same user by sessionId.',
      parameters: {
        type: 'object',
        required: ['sessionId'],
        properties: {
          sessionId: { type: 'string', description: 'Target session ID (e.g. s-abc123)' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'gateloom_github_read_file',
      description: 'Read a file from a connected GitHub repository in memory (secret paths like .env and keys are blocked).',
      parameters: {
        type: 'object',
        required: ['repo', 'path'],
        properties: {
          repo: { type: 'string', description: 'owner/repo' },
          path: { type: 'string', description: 'Repository-relative file path' },
          ref: { type: 'string', description: 'Branch or tag (default main)' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'gateloom_github_create_pr',
      description: 'Open a Pull Request on GitHub from verified patched files using the connected GitHub App token.',
      parameters: {
        type: 'object',
        required: ['repo', 'files'],
        properties: {
          repo: { type: 'string', description: 'owner/repo' },
          title: { type: 'string' },
          body: { type: 'string' },
          branch: { type: 'string' },
          files: {
            type: 'array',
            items: {
              type: 'object',
              required: ['path', 'content'],
              properties: { path: { type: 'string' }, content: { type: 'string' } },
            },
          },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'gateloom_browser_status',
      description: 'Check GateLoom Secure Browser capabilities (Level 1 SSRF-safe header auditor and optional Level 2 Playwright Chromium mode).',
      parameters: { type: 'object', properties: {} },
    },
  },
  {
    type: 'function',
    function: {
      name: 'gateloom_browser_scan_url',
      description: 'Run an SSRF-safe security header audit on a public URL (plus live Playwright console/network/screenshot capture when Level 2 is enabled and installed).',
      parameters: {
        type: 'object',
        required: ['url'],
        properties: { url: { type: 'string', description: 'https://example.com' } },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'gateloom_browser_open',
      description: 'Open a public URL directly inside the user\'s GateLoom Secure Browser panel in real time (audit or live view).',
      parameters: {
        type: 'object',
        required: ['url'],
        properties: {
          url: { type: 'string', description: 'https://example.com' },
          mode: { type: 'string', enum: ['audit', 'live'], description: 'audit (header check) or live (embedded view)' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'gateloom_browser_screenshot',
      description: 'Capture a PNG viewport (or fullPage) screenshot of a public URL via Level 2 Playwright Chromium.',
      parameters: {
        type: 'object',
        required: ['url'],
        properties: {
          url: { type: 'string', description: 'https://example.com' },
          fullPage: { type: 'boolean' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'gateloom_browser_inspect_dom',
      description: 'Inspect a public web page title, meta description, headings, links, forms, and script count (SSRF-safe, works on Level 1 & Level 2).',
      parameters: {
        type: 'object',
        required: ['url'],
        properties: { url: { type: 'string', description: 'https://example.com' } },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'gateloom_browser_extract_text',
      description: 'Extract clean readable text from a public URL with bounded token length (SSRF-safe, works on Level 1 & Level 2).',
      parameters: {
        type: 'object',
        required: ['url'],
        properties: {
          url: { type: 'string', description: 'https://example.com' },
          maxChars: { type: 'number' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'gateloom_browser_interact',
      description: 'Run a safe headless sequence of click/fill/press/wait interactions on a public URL via Level 2 Playwright Chromium and return resulting DOM state (no base64 screenshots; use Live View for human visual inspection).',
      parameters: {
        type: 'object',
        required: ['url', 'steps'],
        properties: {
          url: { type: 'string' },
          steps: {
            type: 'array',
            items: {
              type: 'object',
              required: ['action'],
              properties: {
                action: { type: 'string', enum: ['click', 'fill', 'press', 'wait'] },
                selector: { type: 'string' },
                value: { type: 'string' },
                ms: { type: 'number' },
              },
            },
          },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'gateloom_web_search',
      description: 'Run a real headless web search (no API key required, SSRF-safe) returning structured title, url, and snippet results.',
      parameters: {
        type: 'object',
        required: ['query'],
        properties: {
          query: { type: 'string', description: 'Search query string.' },
          maxResults: { type: 'number', description: 'Maximum results (1..15, default 8).' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'gateloom_web_fetch',
      description: 'Headless URL reader: fetches a public web page or JSON/text URL with bounded streaming size and returns clean readable text, title, and resolved links (zero base64/images).',
      parameters: {
        type: 'object',
        required: ['url'],
        properties: {
          url: { type: 'string', description: 'Public https:// or http:// URL to read.' },
          maxChars: { type: 'number', description: 'Maximum readable chars to return (default 10000, max 16000).' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'gateloom_web_crawl',
      description: 'Headless same-origin BFS web crawler (SSRF-safe on every hop) returning title, status, text preview, and discovered links for each crawled page.',
      parameters: {
        type: 'object',
        required: ['url'],
        properties: {
          url: { type: 'string', description: 'Starting public URL.' },
          maxPages: { type: 'number', description: 'Max pages to crawl (1..10, default 5).' },
          maxDepth: { type: 'number', description: 'Max link depth (0..2, default 1).' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'workspace_list_files',
      description: 'List files and directories inside a local workspace path (requires local access enabled).',
      parameters: { type: 'object', required: ['dirPath'], properties: { dirPath: { type: 'string' } } },
    },
  },
  {
    type: 'function',
    function: {
      name: 'workspace_read_file',
      description: 'Read a text file from disk (blocks secret files like .env and private keys).',
      parameters: { type: 'object', required: ['filePath'], properties: { filePath: { type: 'string' } } },
    },
  },
  {
    type: 'function',
    function: {
      name: 'workspace_write_file',
      description: 'Write or overwrite a text file inside a local workspace (blocks secret files like .env and keys).',
      parameters: { type: 'object', required: ['filePath', 'content'], properties: { filePath: { type: 'string' }, content: { type: 'string' } } },
    },
  },
  {
    type: 'function',
    function: {
      name: 'workspace_run_command',
      description: 'Run a terminal command (git, npm, tests, linters, gh, etc.) with timeout and bounded output.',
      parameters: {
        type: 'object',
        required: ['command'],
        properties: { command: { type: 'string' }, cwd: { type: 'string' } },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'git_status_diff',
      description: 'Inspect git status, short diff stat, and recent commits in a local repository.',
      parameters: { type: 'object', required: ['repoPath'], properties: { repoPath: { type: 'string' } } },
    },
  },
  {
    type: 'function',
    function: {
      name: 'gateloom_update_steps',
      description: 'Publish or update a short ordered task checklist shown live to the user during multi-step work.',
      parameters: {
        type: 'object',
        required: ['steps'],
        properties: {
          steps: {
            type: 'array',
            items: {
              type: 'object',
              required: ['title', 'status'],
              properties: {
                title: { type: 'string' },
                status: { type: 'string', enum: ['pending', 'in_progress', 'done', 'failed', 'skipped'] },
              },
            },
          },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'gateloom_compact_context',
      description: 'Compact older conversation messages and large tool outputs into a structured OpenCode-style checkpoint (<conversation-checkpoint> + <subagents>) while preserving recent context verbatim. Call this whenever you decide the context window is getting full.',
      parameters: {
        type: 'object',
        properties: {
          reason: { type: 'string', description: 'Brief reason for compacting now.' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'gateloom_ask_user',
      description:
        'Pause and ask the user an interactive multiple-choice question (with optional custom text answer) when requirements are ambiguous or before choosing between options. Auto-picks recommended option in full access mode.',
      parameters: {
        type: 'object',
        required: ['question', 'options'],
        properties: {
          question: { type: 'string', description: 'Clear, concise question to show the user.' },
          options: {
            type: 'array',
            items: { type: 'string' },
            description: '2 to 6 concise selectable options.',
          },
          multiSelect: { type: 'boolean', description: 'Allow selecting multiple options (default false).' },
          recommended: { type: 'string', description: 'Optional recommended option label.' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'gateloom_github_repo_posture',
      description: 'Inspect GitHub repository security posture (branch protection, required status checks, Dependabot alerts, secret scanning) using the connected GitHub App token.',
      parameters: {
        type: 'object',
        required: ['repoUrl'],
        properties: {
          repoUrl: { type: 'string', description: 'https://github.com/<owner>/<repo>' },
          defaultBranch: { type: 'string', description: 'Branch name (defaults to main).' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'gateloom_osv_audit',
      description: 'Run a live multi-ecosystem OSV.dev CVE lookup across lockfiles (npm, pnpm, yarn, PyPI, Go, crates.io; up to 500 packages) for a GitHub repo.',
      parameters: {
        type: 'object',
        required: ['repoUrl'],
        properties: { repoUrl: { type: 'string', description: 'https://github.com/<owner>/<repo>' } },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'gateloom_export_sarif',
      description: 'Generate a SARIF 2.1.0 JSON report from a scan ID (or latest scan) suitable for GitHub Security → Code Scanning.',
      parameters: {
        type: 'object',
        properties: { scanId: { type: 'string', description: 'Optional scan ID; defaults to latest scan.' } },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'gateloom_github_get_pr_diff',
      description: 'Fetch the unified diff of a GitHub Pull Request for security review.',
      parameters: {
        type: 'object',
        required: ['repoUrl', 'prNumber'],
        properties: {
          repoUrl: { type: 'string' },
          prNumber: { type: 'number' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'gateloom_github_comment_pr',
      description: 'Post a security review summary comment on a GitHub Pull Request.',
      parameters: {
        type: 'object',
        required: ['repoUrl', 'prNumber', 'body'],
        properties: {
          repoUrl: { type: 'string' },
          prNumber: { type: 'number' },
          body: { type: 'string' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'gateloom_github_pr_gate',
      description: 'Run GateLoom native PR Gate on a GitHub Pull Request: separates PR-introduced vs pre-existing findings, posts a real GitHub Check Run with up to 50 inline annotations, and updates the sticky PR comment (supports dryRun).',
      parameters: {
        type: 'object',
        required: ['repoUrl', 'prNumber'],
        properties: {
          repoUrl: { type: 'string' },
          prNumber: { type: 'number' },
          failOn: { type: 'string', enum: ['critical', 'high', 'medium', 'low'] },
          dryRun: { type: 'boolean' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'gateloom_reachability_audit',
      description: 'Analyze whether OSV-CVE vulnerable dependencies are actually imported and called in JS/TS/Python/Go source files (AST-based reachability: reachable, imported, unreachable, or unknown).',
      parameters: {
        type: 'object',
        properties: {
          repoUrl: { type: 'string' },
          path: { type: 'string' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'gateloom_supply_chain_behavior',
      description: 'Pre-advisory supply-chain behavioral analysis: Levenshtein typosquat detection (npm/PyPI), suspicious install scripts, untrusted HTTP/IP package sources, obfuscation, and credential-exfiltration combos.',
      parameters: {
        type: 'object',
        properties: {
          repoUrl: { type: 'string' },
          path: { type: 'string' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'gateloom_polyglot_sast',
      description: 'Multi-language SAST combining TypeScript Compiler AST taint analysis (TS/JS) with comment-aware security rules for Python, Go, Java, Rust, and C/C++.',
      parameters: {
        type: 'object',
        properties: {
          repoUrl: { type: 'string' },
          path: { type: 'string' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'gateloom_custom_rules',
      description: 'Evaluate user-defined organization policy rules from .gateloom/rules.yml (or inline rulesYaml) across a GitHub repo or local workspace.',
      parameters: {
        type: 'object',
        properties: {
          repoUrl: { type: 'string' },
          path: { type: 'string' },
          rulesYaml: { type: 'string' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'gateloom_ci_harden',
      description: 'Audit GitHub Actions workflows for egress/tampering posture (harden-runner, persist-credentials, timeout-minutes, remote exec, GITHUB_ENV injection) and generate a hardened snippet.',
      parameters: {
        type: 'object',
        properties: {
          repoUrl: { type: 'string' },
          path: { type: 'string' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'gateloom_inspect_tarball',
      description: 'Fetch a public npm package tarball from registry.npmjs.org in memory (zero execution, zero disk writes) and run pre-advisory supply-chain behavioral analysis on its contents.',
      parameters: {
        type: 'object',
        required: ['packageName'],
        properties: {
          packageName: { type: 'string' },
          version: { type: 'string' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'gateloom_github_list_branches',
      description: 'List branches (and protection status) in a connected GitHub repository.',
      parameters: {
        type: 'object',
        required: ['repoUrl'],
        properties: { repoUrl: { type: 'string' } },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'gateloom_github_commit_file',
      description:
        'Create or update a file directly in a connected GitHub repository (works even on empty repositories with zero commits/branches!). Blocks secret files like .env and private keys.',
      parameters: {
        type: 'object',
        required: ['repoUrl', 'filePath', 'content'],
        properties: {
          repoUrl: { type: 'string' },
          filePath: { type: 'string' },
          content: { type: 'string' },
          message: { type: 'string' },
          branch: { type: 'string' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'gateloom_github_create_branch',
      description: 'Create a new branch from a base branch in a connected GitHub repository.',
      parameters: {
        type: 'object',
        required: ['repoUrl', 'branchName'],
        properties: {
          repoUrl: { type: 'string' },
          branchName: { type: 'string' },
          fromBranch: { type: 'string', description: 'Base branch (default: main).' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'gateloom_github_search_code',
      description: 'Search code inside a connected GitHub repository for risky patterns (e.g. eval(, rejectUnauthorized: false, dangerouslySetInnerHTML, 0.0.0.0).',
      parameters: {
        type: 'object',
        required: ['repoUrl', 'query'],
        properties: {
          repoUrl: { type: 'string' },
          query: { type: 'string' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'gateloom_github_bump_cve_pr',
      description: 'Open a Dependabot-style one-click version-bump PR updating a single package in package.json for an OSV-CVE fix.',
      parameters: {
        type: 'object',
        required: ['repoUrl', 'packageName', 'fixedVersion'],
        properties: {
          repoUrl: { type: 'string' },
          packageName: { type: 'string' },
          fixedVersion: { type: 'string' },
          manifestPath: { type: 'string', description: 'Defaults to package.json.' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'gateloom_runtime_probe',
      description: 'Run an agentless SSRF-safe live runtime surface probe (HTTP/TLS headers + accidental public exposure check for /.env, /.git/HEAD, /actuator/env, /metrics, /debug/vars, /swagger.json).',
      parameters: {
        type: 'object',
        required: ['url'],
        properties: { url: { type: 'string', description: 'Public https:// or http:// URL to probe.' } },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'gateloom_scan_image',
      description: 'Scan a container image for OS & layer CVEs using local Trivy CLI when installed, or run honest static tag/digest/EOL checks when Trivy is absent.',
      parameters: {
        type: 'object',
        required: ['image'],
        properties: { image: { type: 'string', description: 'Container image reference (e.g. node:22-alpine or ghcr.io/org/app:1.0).' } },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'gateloom_ast_sast',
      description: 'Run real TypeScript Compiler AST + intra-procedural taint analysis (SQLi, CMDi, path traversal, SSRF, eval/Function) on a GitHub repo or local path.',
      parameters: {
        type: 'object',
        properties: {
          repoUrl: { type: 'string', description: 'Optional https://github.com/<owner>/<repo> URL.' },
          localPath: { type: 'string', description: 'Optional local directory or file path (requires local access).' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'gateloom_spawn_subagents',
      description: 'Spawn 1 to 6 independent child subagents in parallel (you decide how many — e.g. 2, 3, 4, 5, or 6 based on the task). Each subagent gets full access to all GateLoom tools, runs its own uncapped autonomous loop with zero interference from sibling subagents, and reports back to you so you can synthesize one unified OpenUI Lang dashboard.',
      parameters: {
        type: 'object',
        properties: {
          tasks: {
            type: 'array',
            description: 'Independent parallel tasks to delegate (maximum 6 per call).',
            minItems: 1,
            maxItems: 6,
            items: {
              type: 'object',
              properties: {
                role: { type: 'string', description: 'Short 2-4 word role title, e.g. "CI/CD Auditor" or "Supply-Chain Scout".' },
                task: { type: 'string', description: 'Clear, self-contained task description including exact repo/URL/package names.' },
              },
              required: ['role', 'task'],
            },
          },
        },
        required: ['tasks'],
      },
    },
  },
];

/**
 * Resolves a local workspace path and, when a workspace root (`deps.workspaceContext.localPath`)
 * is active, prevents directory traversal outside that root.
 */
export function resolveScopedLocalPath(rawPath: string, deps: Pick<AgentToolDeps, 'workspaceContext'>): string {
  const target = path.resolve(rawPath.trim());
  const rootRaw = deps.workspaceContext?.localPath?.trim();
  if (!rootRaw) return target;
  const root = path.resolve(rootRaw);
  const rel = path.relative(root, target);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new Error(`Refusing to access path outside active workspace root: ${target}`);
  }
  return target;
}

function assertLocalAllowed(deps: AgentToolDeps) {
  if (!deps.localPathsAllowed) {
    throw new Error('Local workspace tools are disabled on this server. Enable GATELOOM_ALLOW_LOCAL_PATHS=1 to allow them.');
  }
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

const TOOL_ALIASES: Record<string, string> = {
  gateloom_github_list_prs: 'gateloom_list_prs',
  gateloom_github_list_actions: 'gateloom_list_actions',
  gateloom_github_rerun_action: 'gateloom_rerun_action',
  gateloom_github_dispatch_workflow: 'gateloom_dispatch_workflow',
};

function emptyOrNoConfigResult(target: string, err: unknown) {
  const msg = err instanceof Error ? err.message : String(err);
  if (/no scannable configuration files found/i.test(msg)) {
    return {
      output: { ok: true, target, status: 'no_config_files', filesScanned: 0, totalFindings: 0, note: msg },
      summary: `Scanned ${target}: 0 findings (no scannable config files yet)`,
    };
  }
  if (/repository .+ is empty/i.test(msg)) {
    return {
      output: { ok: true, target, status: 'empty_repo', filesScanned: 0, totalFindings: 0, note: msg },
      summary: `Scanned ${target}: empty repo (0 commits / 0 files yet)`,
    };
  }
  return null;
}

export async function execAgentTool(
  rawName: string,
  args: Record<string, unknown>,
  deps: AgentToolDeps
): Promise<{ output: unknown; summary: string; scan?: ScanRun; fileChange?: ComposerFileChange; cwd?: string; exitCode?: number }> {
  const name = TOOL_ALIASES[rawName] ?? rawName;
  const { store } = deps;
  switch (name) {
    case 'gateloom_doctor': {
      const ghApp = getGitHubAppConfig();
      return {
        output: {
          node: process.version,
          platform: `${process.platform}/${process.arch}`,
          llmMode: deps.providerConfig.mode,
          model: deps.providerConfig.model,
          githubApp: { configured: ghApp.configured, slug: ghApp.slug || null },
        },
        summary: `Node ${process.version} · ${deps.providerConfig.model} · GitHub App ${ghApp.configured ? 'configured' : 'not configured'}`,
      };
    }
    case 'gateloom_list_scans': {
      const scans = store.list(deps.tenantId).slice(0, 12);
      return { output: scans, summary: `${scans.length} saved scan(s)` };
    }
    case 'gateloom_get_scan': {
      const id = typeof args.scanId === 'string' && args.scanId.trim() ? args.scanId.trim() : store.list(deps.tenantId)[0]?.id;
      const run = id ? store.get(id, deps.tenantId) : undefined;
      if (!run) throw new Error('No matching scan found.');
      return { output: summarizeScan(run), summary: `${run.id}: ${run.summary.totalFindings} finding(s)`, scan: run };
    }
    case 'gateloom_explain': {
      const latestId = store.list(deps.tenantId)[0]?.id;
      const run = latestId ? store.get(latestId, deps.tenantId) : undefined;
      if (!run) throw new Error('No active scan yet. Scan a repo first.');
      const q = String(args.id ?? '').toUpperCase();
      const chain = run.chains.find((c) => c.chainId === q);
      if (chain) return { output: chain, summary: `Explained ${chain.chainId}` };
      const finding = run.findings.find((f) => f.ruleId === q);
      if (finding) return { output: finding, summary: `Explained ${finding.ruleId}` };
      throw new Error(`No ${q} found in latest scan ${run.id}.`);
    }
    case 'gateloom_github_list_repos': {
      const instId = deps.githubInstallationId;
      if (!instId) {
        throw new Error('No GitHub App installation connected. Sign in and connect the GateLoom GitHub App first.');
      }
      const repos = await listInstallationRepos(instId);
      return {
        output: { count: repos.length, repos: repos.map((r) => ({ fullName: r.fullName, private: r.private, defaultBranch: r.defaultBranch })) },
        summary: `Listed ${repos.length} GitHub App repo(s)`,
      };
    }
    case 'gateloom_github_read_file': {
      const slug = resolveScopedRepo(args.repo, deps);
      const [owner, repo] = slug.split('/');
      const filePath = String(args.path ?? '').trim();
      const ref = typeof args.ref === 'string' && args.ref.trim() ? args.ref.trim() : 'main';
      if (!owner || !repo || !filePath) throw new Error('Expected repo "owner/repo" and file path.');
      if (isSecretRepoPath(filePath)) throw new Error(`Refusing to read secret file path: ${filePath}`);
      const token = await resolveGitHubToken(deps);
      const payload = await fetchGitHubRepoFilePayload(owner, repo, filePath, ref, token);
      const rawContent = payload.binary ? '[binary omitted]' : payload.content;
      const truncated = rawContent.length > 24_000;
      return {
        output: {
          repo: slug,
          path: filePath,
          ref,
          mimeType: payload.mimeType,
          size: payload.size,
          totalChars: rawContent.length,
          truncated,
          content: truncated ? `${rawContent.slice(0, 16_000)}\n... [truncated ${rawContent.length - 22_000} chars] ...\n${rawContent.slice(-6_000)}` : rawContent,
        },
        summary: `Read ${slug}/${filePath} (${payload.size} B${truncated ? ', truncated' : ''})`,
      };
    }
    case 'gateloom_github_create_pr': {
      const slug = resolveScopedRepo(args.repo, deps);
      const [owner, repo] = slug.split('/');
      const rawFiles = Array.isArray(args.files) ? (args.files as Array<{ path?: unknown; content?: unknown }>) : [];
      const files = rawFiles.filter(
        (f): f is { path: string; content: string } => typeof f?.path === 'string' && f.path.trim().length > 0 && typeof f?.content === 'string',
      );
      if (!owner || !repo || files.length === 0) throw new Error('Expected repo "owner/repo" and non-empty files[].');
      const token = (await resolveGitHubToken(deps, {
        required: true,
        message: 'Connect the GateLoom GitHub App first to open Pull Requests.',
      }))!;
      const slugId = Date.now().toString(36);
      const pr = await createGitHubPullRequestFromPatches({
        owner,
        repo,
        branchName: typeof args.branch === 'string' && args.branch.trim() ? args.branch.trim() : `gateloom/fix-${slugId}`,
        title: typeof args.title === 'string' && args.title.trim() ? args.title.trim() : `security: apply GateLoom verified fixes (${slugId})`,
        body: typeof args.body === 'string' && args.body.trim() ? args.body.trim() : 'Automated verified configuration patches created by GateLoom Composer.',
        files,
        token,
      });
      return { output: pr, summary: `Opened PR #${pr.number} on ${slug}` };
    }
    case 'gateloom_browser_status': {
      const level2Enabled = isLevel2BrowserEnabled();
      return {
        output: { level1: true, level2Enabled, mode: level2Enabled ? 'playwright' : 'headers' },
        summary: `Browser: Level 1 headers active · Level 2 ${level2Enabled ? 'enabled' : 'disabled'}`,
      };
    }
    case 'gateloom_browser_scan_url': {
      const url = String(args.url ?? '').trim();
      if (!url) throw new Error('Missing url parameter.');
      const report = await scanUrlWithOptionalPlaywright(url, isLevel2BrowserEnabled(), { includeScreenshot: false });
      return {
        output: {
          url: report.finalUrl,
          statusCode: report.statusCode,
          grade: report.grade,
          score: report.score,
          engine: report.engine ?? 'headers',
          level2Note: report.level2Note,
          pageTitle: report.pageTitle,
          consoleErrors: report.consoleErrors,
          failedRequests: report.failedRequests,
          checks: report.checks.map((c) => ({ id: c.id, label: c.label, status: c.status, value: c.value })),
        },
        summary: `Audited ${report.finalUrl}: Grade ${report.grade} (${report.score}/100, engine=${report.engine ?? 'headers'})`,
      };
    }
    case 'gateloom_browser_open': {
      const rawUrl = String(args.url ?? '').trim();
      const target = validatePublicHttpUrl(rawUrl);
      const mode: 'audit' | 'live' = args.mode === 'live' ? 'live' : 'audit';
      broadcastEvent('browser:open', { url: target.toString(), mode, ts: Date.now() }, deps.tenantId);
      return {
        output: { ok: true, url: target.toString(), mode },
        summary: `Opened ${target.toString()} in Secure Browser (${mode})`,
      };
    }
    case 'gateloom_browser_screenshot': {
      const url = String(args.url ?? '').trim();
      const fullPage = Boolean(args.fullPage);
      const shot = await capturePublicPageScreenshot(url, fullPage);
      return {
        output: {
          ok: true,
          url: shot.url,
          bytes: shot.bytes,
          fullPage,
          note: 'Screenshot captured cleanly (raw base64 image omitted from text context to prevent token overflow).',
        },
        summary: `Captured ${fullPage ? 'full-page ' : ''}screenshot of ${shot.url} (${shot.bytes} B)`,
      };
    }
    case 'gateloom_browser_inspect_dom': {
      const url = String(args.url ?? '').trim();
      const dom = await inspectPublicPageDom(url);
      return {
        output: dom,
        summary: `Inspected DOM of ${dom.url} (${dom.headings.length} headings, ${dom.links.length} links, ${dom.formCount} forms)`,
      };
    }
    case 'gateloom_browser_extract_text': {
      const url = String(args.url ?? '').trim();
      const maxChars = typeof args.maxChars === 'number' ? args.maxChars : 6000;
      const extracted = await extractPublicPageText(url, maxChars);
      return {
        output: extracted,
        summary: `Extracted ${extracted.text.length} chars from ${extracted.url}${extracted.truncated ? ' (truncated)' : ''}`,
      };
    }
    case 'gateloom_browser_interact': {
      const url = String(args.url ?? '').trim();
      const steps = Array.isArray(args.steps) ? (args.steps as BrowserActionStep[]) : [];
      const res = await runPlaywrightInteractions(url, steps, false);
      return {
        output: res,
        summary: `Executed ${res.executed.length} headless browser action(s) on ${res.url}`,
      };
    }
    case 'gateloom_web_search': {
      const query = String(args.query ?? '').trim();
      const maxResults = typeof args.maxResults === 'number' ? args.maxResults : 8;
      const res = await searchPublicWeb(query, maxResults);
      return {
        output: res,
        summary: `Searched "${res.query}": ${res.count} result(s)`,
      };
    }
    case 'gateloom_web_fetch': {
      const url = String(args.url ?? '').trim();
      const maxChars = typeof args.maxChars === 'number' ? args.maxChars : 10_000;
      const page = await fetchCleanWebPage(url, maxChars);
      return {
        output: page,
        summary: `Fetched ${page.url} (${page.text.length} chars, ${page.links.length} links${page.truncated ? ', truncated' : ''})`,
      };
    }
    case 'gateloom_web_crawl': {
      const url = String(args.url ?? '').trim();
      const maxPages = typeof args.maxPages === 'number' ? args.maxPages : 5;
      const maxDepth = typeof args.maxDepth === 'number' ? args.maxDepth : 1;
      const crawl = await crawlPublicSite(url, maxPages, maxDepth);
      return {
        output: crawl,
        summary: `Crawled ${crawl.pagesCrawled} page(s) from ${crawl.origin} (${crawl.discoveredUrls.length} discovered)`,
      };
    }
    case 'gateloom_list_chat_sessions': {
      const tenant = deps.tenantId ?? 'default';
      const list = chatSessionsDb.list(tenant).slice(0, 30);
      return { output: { sessions: list }, summary: `Listed ${list.length} chat session(s)` };
    }
    case 'gateloom_read_chat_session': {
      const tenant = deps.tenantId ?? 'default';
      const sid = String(args.sessionId ?? '').trim();
      if (!sid) throw new Error('sessionId is required.');
      const session = chatSessionsDb.get(tenant, sid);
      if (!session) throw new Error(`Chat session not found: ${sid}`);
      const messages = session.messages.slice(-40).map((m) => {
        const msg = m as { role?: string; text?: string };
        return { role: msg.role ?? 'unknown', text: String(msg.text ?? '').slice(0, 2000) };
      });
      return {
        output: { id: session.id, title: session.title, messageCount: session.messageCount, messages },
        summary: `Read ${messages.length} message(s) from "${session.title}"`,
      };
    }
    case 'gateloom_scan_repo': {
      const repoUrl = String(args.repoUrl ?? '').trim();
      let snapshot;
      try {
        snapshot = await fetchGitHubRepoSnapshot(repoUrl, await resolveGitHubToken(deps));
      } catch (err) {
        const clean = emptyOrNoConfigResult(repoUrl, err);
        if (clean) return clean;
        throw err;
      }
      const run = await executeScanPipeline('github', repoUrl, snapshot.files, deps.providerConfig, {
        sessionId: deps.sessionId,
        coverage: snapshot.coverage,
      });
      store.save(run, deps.tenantId);
      return { output: summarizeScan(run), summary: `Scanned ${repoUrl}: ${run.summary.totalFindings} finding(s)`, scan: run };
    }
    case 'gateloom_github_repo_posture': {
      const repoUrl = String(args.repoUrl ?? '').trim();
      const m = repoUrl.match(/github\.com\/([^/\s]+)\/([^/\s#?]+)/i);
      if (!m) throw new Error('Provide a valid https://github.com/<owner>/<repo> URL.');
      const owner = m[1];
      const repo = m[2].replace(/\.git$/i, '');
      const branch = String(args.defaultBranch ?? 'main').trim() || 'main';
      const posture = await fetchGitHubRepoPosture(owner, repo, branch, await resolveGitHubToken(deps));
      const findings = postureSnapshotToFindings(posture, branch);
      return { output: { owner, repo, branch, posture, findings }, summary: `Posture checked for ${owner}/${repo} (${findings.length} gap(s))` };
    }
    case 'gateloom_osv_audit': {
      const repoUrl = String(args.repoUrl ?? '').trim();
      const snapshot = await fetchGitHubRepoSnapshot(repoUrl, await resolveGitHubToken(deps));
      const res = await runOsvLockfileAudit(snapshot.files);
      return {
        output: {
          repoUrl,
          packagesChecked: res.packagesChecked,
          online: res.online,
          note: res.note,
          vulnerableCount: res.findings.length,
          findingsTruncated: res.findings.length > 50,
          findings: res.findings.slice(0, 50),
        },
        summary: `OSV.dev checked ${res.packagesChecked} pkg(s): ${res.findings.length} vulnerable`,
      };
    }
    case 'gateloom_export_sarif': {
      const sid = String(args.scanId ?? '').trim();
      const target = sid ? store.get(sid, deps.tenantId) : store.list(deps.tenantId)[0] ? store.get(store.list(deps.tenantId)[0].id, deps.tenantId) : null;
      if (!target) throw new Error(sid ? `Scan not found: ${sid}` : 'No scans found yet.');
      const sarif = buildSarifReport(target) as {
        version?: string;
        runs?: Array<{ results?: unknown[]; tool?: { driver?: { rules?: unknown[] } } }>;
      };
      const run0 = sarif.runs?.[0];
      const allResults = run0?.results ?? [];
      return {
        output: {
          version: sarif.version,
          scanId: target.id,
          totalResults: allResults.length,
          resultsTruncated: allResults.length > 25,
          results: allResults.slice(0, 25),
          rulesCount: run0?.tool?.driver?.rules?.length ?? 0,
        },
        summary: `Generated SARIF 2.1.0 for scan ${target.id} (${allResults.length} result(s))`,
      };
    }
    case 'gateloom_github_get_pr_diff': {
      const { owner, repo } = parseOwnerRepo(String(args.repoUrl ?? ''));
      const prNumber = Number(args.prNumber);
      const token = (await resolveGitHubToken(deps, { required: true }))!;
      const res = await getPullRequestDiff(owner, repo, prNumber, token);
      return { output: res, summary: `Fetched diff for ${owner}/${repo}#${prNumber} (${res.diff.length} chars)` };
    }
    case 'gateloom_supply_chain_behavior': {
      const repoUrl = typeof args.repoUrl === 'string' && args.repoUrl.trim() ? args.repoUrl.trim() : '';
      const localPath = typeof args.path === 'string' && args.path.trim() ? args.path.trim() : '';
      let files;
      if (repoUrl) {
        const token = await resolveGitHubToken(deps);
        files = (await fetchGitHubRepoSnapshot(repoUrl, token)).files;
      } else if (localPath) {
        if (!deps.localPathsAllowed) {
          throw new Error('Local workspace paths are disabled (set GATELOOM_ALLOW_LOCAL_PATHS=1 or pass repoUrl).');
        }
        const manifests = await collectConfigFiles(localPath).catch(() => []);
        const sources = await collectSastSourceFiles(localPath).catch(() => []);
        files = [...manifests, ...sources];
      } else {
        throw new Error('Provide repoUrl or path.');
      }
      const report = analyzeSupplyChainBehavior(files);
      return {
        output: report,
        summary: `Supply-chain behavior: ${report.findings.length} finding(s) (${report.summary.typosquats} typosquats, ${report.summary.installScripts} install scripts, ${report.summary.obfuscation} obfuscation)`,
      };
    }
    case 'gateloom_custom_rules': {
      const repoUrl = typeof args.repoUrl === 'string' && args.repoUrl.trim() ? args.repoUrl.trim() : '';
      const localPath = typeof args.path === 'string' && args.path.trim() ? args.path.trim() : '';
      const rulesYaml = typeof args.rulesYaml === 'string' && args.rulesYaml.trim() ? args.rulesYaml : undefined;
      let files;
      if (repoUrl) {
        const token = await resolveGitHubToken(deps);
        files = (await fetchGitHubRepoSnapshot(repoUrl, token)).files;
      } else if (localPath) {
        if (!deps.localPathsAllowed) {
          throw new Error('Local workspace paths are disabled (set GATELOOM_ALLOW_LOCAL_PATHS=1 or pass repoUrl).');
        }
        const manifests = await collectConfigFiles(localPath).catch(() => []);
        const sources = await collectSastSourceFiles(localPath).catch(() => []);
        files = [...manifests, ...sources];
      } else {
        throw new Error('Provide repoUrl or path.');
      }
      const report = runCustomRulesScan(files, rulesYaml);
      return {
        output: report,
        summary: `Custom rules (${report.rulesLoaded} loaded, ${report.filesEvaluated} files): ${report.findings.length} finding(s)`,
      };
    }
    case 'gateloom_inspect_tarball': {
      const packageName = String(args.packageName ?? '').trim();
      const version = typeof args.version === 'string' && args.version.trim() ? args.version.trim() : 'latest';
      const report = await inspectNpmTarball(packageName, version);
      return {
        output: report,
        summary: `Inspected ${report.packageName}@${report.version} tarball (${report.entriesInspected} entries, ${report.compressedBytes} B): ${report.findings.length} finding(s)`,
      };
    }
    case 'gateloom_ci_harden': {
      const repoUrl = typeof args.repoUrl === 'string' && args.repoUrl.trim() ? args.repoUrl.trim() : '';
      const localPath = typeof args.path === 'string' && args.path.trim() ? args.path.trim() : '';
      let files;
      if (repoUrl) {
        const token = await resolveGitHubToken(deps);
        files = (await fetchGitHubRepoSnapshot(repoUrl, token)).files;
      } else if (localPath) {
        if (!deps.localPathsAllowed) {
          throw new Error('Local workspace paths are disabled (set GATELOOM_ALLOW_LOCAL_PATHS=1 or pass repoUrl).');
        }
        files = await collectConfigFiles(localPath);
      } else {
        throw new Error('Provide repoUrl or path.');
      }
      const report = analyzeCiRunnerHardening(files);
      return {
        output: report,
        summary: `CI runner hardening (${report.workflowsScanned} workflow(s)): ${report.findings.length} finding(s)`,
      };
    }
    case 'gateloom_polyglot_sast': {
      const repoUrl = typeof args.repoUrl === 'string' && args.repoUrl.trim() ? args.repoUrl.trim() : '';
      const localPath = typeof args.path === 'string' && args.path.trim() ? args.path.trim() : '';
      let files;
      if (repoUrl) {
        const token = await resolveGitHubToken(deps);
        files = (await fetchGitHubRepoSnapshot(repoUrl, token)).files;
      } else if (localPath) {
        if (!deps.localPathsAllowed) {
          throw new Error('Local workspace paths are disabled (set GATELOOM_ALLOW_LOCAL_PATHS=1 or pass repoUrl).');
        }
        files = await collectSastSourceFiles(localPath);
      } else {
        throw new Error('Provide repoUrl or path.');
      }
      const report = runPolyglotSastScan(files);
      return {
        output: report,
        summary: `Polyglot SAST: ${report.filesScanned} file(s) across ${Object.keys(report.languagesScanned).join(', ') || 'none'} — ${report.findings.length} finding(s)`,
      };
    }
    case 'gateloom_reachability_audit': {
      const repoUrl = typeof args.repoUrl === 'string' && args.repoUrl.trim() ? args.repoUrl.trim() : '';
      const localPath = typeof args.path === 'string' && args.path.trim() ? args.path.trim() : '';
      let lockFiles;
      let sourceFiles;
      if (repoUrl) {
        const token = await resolveGitHubToken(deps);
        const snapshot = await fetchGitHubRepoSnapshot(repoUrl, token);
        lockFiles = snapshot.files;
        sourceFiles = snapshot.files;
      } else if (localPath) {
        if (!deps.localPathsAllowed) {
          throw new Error('Local workspace paths are disabled (set GATELOOM_ALLOW_LOCAL_PATHS=1 or pass repoUrl).');
        }
        lockFiles = await collectConfigFiles(localPath);
        sourceFiles = await collectSastSourceFiles(localPath).catch(() => []);
      } else {
        throw new Error('Provide repoUrl or path.');
      }
      const osv = await runOsvLockfileAudit(lockFiles);
      const report = analyzeDependencyReachability(sourceFiles, osv.findings);
      return {
        output: report,
        summary: `Reachability (${report.filesAnalyzed} source file(s)): ${report.reachable} reachable, ${report.imported} imported, ${report.unreachable} unreachable, ${report.unknown} unknown`,
      };
    }
    case 'gateloom_github_pr_gate': {
      const { owner, repo } = parseOwnerRepo(String(args.repoUrl ?? ''));
      const prNumber = Number(args.prNumber);
      const token = (await resolveGitHubToken(deps, { required: true }))!;
      const failOnRaw = typeof args.failOn === 'string' ? args.failOn.toLowerCase() : 'high';
      const failOn: PrGateFailSeverity = (['critical', 'high', 'medium', 'low'].includes(failOnRaw) ? failOnRaw : 'high') as PrGateFailSeverity;
      const dryRun = Boolean(args.dryRun);
      const res = await runPullRequestGate({ owner, repo, prNumber, token, failOn, dryRun });
      broadcastEvent('workspace:changed', { reason: 'pr_gate', repo: `${owner}/${repo}`, prNumber, scanId: res.scanId });
      broadcastEvent('pr_gate:completed', {
        repo: `${owner}/${repo}`,
        prNumber,
        scanId: res.scanId,
        conclusion: res.evaluation.conclusion,
        prIntroduced: res.evaluation.prIntroduced.length,
      });
      return {
        output: res,
        summary: `PR Gate ${res.evaluation.conclusion.toUpperCase()} for ${owner}/${repo}#${prNumber} (${res.evaluation.prIntroduced.length} PR-introduced, ${res.evaluation.preExisting.length} pre-existing${dryRun ? ', dry-run' : ''})`,
      };
    }
    case 'gateloom_github_comment_pr': {
      const { owner, repo } = parseOwnerRepo(String(args.repoUrl ?? ''));
      const prNumber = Number(args.prNumber);
      const body = String(args.body ?? '').trim();
      const token = (await resolveGitHubToken(deps, { required: true }))!;
      const res = await commentOnPullRequest(owner, repo, prNumber, body, token);
      return { output: res, summary: `Commented on ${owner}/${repo}#${prNumber}` };
    }
    case 'gateloom_github_list_branches': {
      const { owner, repo } = parseOwnerRepo(String(args.repoUrl ?? ''));
      const token = (await resolveGitHubToken(deps, { required: true }))!;
      const branches = await listRepoBranches(owner, repo, token);
      return { output: { owner, repo, branches }, summary: `Listed ${branches.length} branch(es) in ${owner}/${repo}` };
    }
    case 'gateloom_github_commit_file': {
      const { owner, repo } = parseOwnerRepo(String(args.repoUrl ?? ''));
      const filePath = String(args.filePath ?? '').trim();
      if (isSecretRepoPath(filePath)) {
        throw new Error(`Refusing to commit secret-sensitive file: ${filePath}`);
      }
      const content = String(args.content ?? '');
      const message = String(args.message ?? '').trim() || `chore: add ${filePath}`;
      const branch = String(args.branch ?? 'main').trim() || 'main';
      const token = (await resolveGitHubToken(deps, { required: true }))!;
      const committed = await commitRepoFile(owner, repo, filePath, content, message, branch, token);
      return {
        output: committed,
        summary: `${committed.created ? 'Created' : 'Updated'} ${committed.path} on ${owner}/${repo}@${committed.branch} (${committed.commitSha.slice(0, 7)})`,
      };
    }
    case 'gateloom_github_create_branch': {
      const { owner, repo } = parseOwnerRepo(String(args.repoUrl ?? ''));
      const branchName = String(args.branchName ?? '').trim();
      const fromBranch = String(args.fromBranch ?? 'main').trim() || 'main';
      const token = (await resolveGitHubToken(deps, { required: true }))!;
      const created = await createRepoBranch(owner, repo, branchName, fromBranch, token);
      return { output: created, summary: `Created branch ${branchName} in ${owner}/${repo}` };
    }
    case 'gateloom_github_search_code': {
      const { owner, repo } = parseOwnerRepo(String(args.repoUrl ?? ''));
      const query = String(args.query ?? '').trim();
      const token = (await resolveGitHubToken(deps, { required: true }))!;
      const items = await searchRepoCode(owner, repo, query, token);
      return { output: { owner, repo, query, count: items.length, items }, summary: `Found ${items.length} match(es) for "${query}" in ${owner}/${repo}` };
    }
    case 'gateloom_github_bump_cve_pr': {
      const { owner, repo } = parseOwnerRepo(String(args.repoUrl ?? ''));
      const packageName = String(args.packageName ?? '').trim();
      const fixedVersion = String(args.fixedVersion ?? '').trim();
      const manifestPath = String(args.manifestPath ?? 'package.json').trim() || 'package.json';
      const token = (await resolveGitHubToken(deps, { required: true }))!;
      const pr = await createOsvBumpPullRequest(owner, repo, packageName, fixedVersion, token, manifestPath);
      return { output: pr, summary: `Opened bump PR #${pr.number} (${packageName} → ${fixedVersion})` };
    }
    case 'gateloom_runtime_probe': {
      const targetUrl = String(args.url ?? '').trim();
      const report = await runRuntimeSurfaceProbe(targetUrl);
      const exposed = report.exposedEndpoints.filter((e) => e.exposed).length;
      return {
        output: report,
        summary: `Runtime probe ${report.targetUrl}: Grade ${report.grade} (${report.score}/100), ${exposed} exposed endpoint(s)`,
      };
    }
    case 'gateloom_scan_image': {
      const image = String(args.image ?? '').trim();
      const report = scanContainerImage(image);
      return {
        output: report,
        summary: `Image scan ${report.image} (${report.engine}): ${report.findings.length} finding(s)`,
      };
    }
    case 'gateloom_ast_sast': {
      const repoUrl = String(args.repoUrl ?? '').trim();
      const localPath = String(args.localPath ?? '').trim();
      let inputs;
      if (repoUrl) {
        inputs = (await fetchGitHubRepoSnapshot(repoUrl, await resolveGitHubToken(deps))).files;
      } else if (localPath) {
        assertLocalAllowed(deps);
        inputs = await collectConfigFiles(localPath);
      } else {
        throw new Error('Provide either repoUrl or localPath.');
      }
      const findings = runAstSastScan(inputs);
      return {
        output: { target: repoUrl || localPath, filesScanned: inputs.length, findingsCount: findings.length, findings },
        summary: `AST SAST scanned ${inputs.length} file(s): ${findings.length} taint/AST finding(s)`,
      };
    }
    case 'gateloom_scan_local': {
      assertLocalAllowed(deps);
      const target = String(args.path ?? '').trim();
      let inputs;
      try {
        inputs = await collectConfigFiles(target);
      } catch (err) {
        const clean = emptyOrNoConfigResult(target, err);
        if (clean) return clean;
        throw err;
      }
      const run = await executeScanPipeline('local', `local:${target}`, inputs, deps.providerConfig, { sessionId: deps.sessionId });
      store.save(run, deps.tenantId);
      return { output: summarizeScan(run), summary: `Scanned ${target}: ${run.summary.totalFindings} finding(s)`, scan: run };
    }
    case 'gateloom_list_prs': {
      const token = (await resolveGitHubToken(deps, {
        required: true,
        message: 'Connect GitHub first (Settings → Integrations or `gh auth login`).',
      }))!;
      const repo = resolveScopedRepo(args.repo, deps);
      const prs = await listPullRequests(token, repo, 'open', 15);
      return { output: prs, summary: `${prs.length} open PR(s) in ${repo}` };
    }
    case 'gateloom_list_actions': {
      const token = (await resolveGitHubToken(deps, {
        required: true,
        message: 'Connect GitHub first (Settings → Integrations or `gh auth login`).',
      }))!;
      const repo = resolveScopedRepo(args.repo, deps);
      const runs = await listWorkflowRuns(token, repo, 10);
      return { output: runs, summary: `${runs.length} workflow run(s) in ${repo}` };
    }
    case 'gateloom_rerun_action': {
      const token = (await resolveGitHubToken(deps, {
        required: true,
        message: 'Connect GitHub first (requires actions:write scope).',
      }))!;
      const repo = resolveScopedRepo(args.repo, deps);
      const runId = Number(args.runId);
      await rerunWorkflowRun(token, repo, runId);
      return { output: { ok: true, repo, runId }, summary: `Re-ran run ${runId} in ${repo}` };
    }
    case 'gateloom_dispatch_workflow': {
      const token = (await resolveGitHubToken(deps, {
        required: true,
        message: 'Connect GitHub first (requires actions:write scope).',
      }))!;
      const repo = resolveScopedRepo(args.repo, deps);
      const workflow = String(args.workflow ?? '').trim();
      const ref = typeof args.ref === 'string' && args.ref.trim() ? args.ref.trim() : 'main';
      await dispatchWorkflow(token, repo, workflow, ref);
      return { output: { ok: true, repo, workflow, ref }, summary: `Dispatched ${workflow} on ${ref} in ${repo}` };
    }
    case 'workspace_list_files': {
      assertLocalAllowed(deps);
      const dir = resolveScopedLocalPath(String(args.dirPath ?? ''), deps);
      const entries = fs.readdirSync(dir, { withFileTypes: true })
        .filter((e) => e.name !== 'node_modules' && e.name !== '.git')
        .slice(0, 120)
        .map((e) => ({ name: e.name, type: e.isDirectory() ? 'dir' : 'file' }));
      return { output: { dir, entries }, summary: `Listed ${entries.length} entries in ${dir}` };
    }
    case 'workspace_read_file': {
      assertLocalAllowed(deps);
      const target = resolveScopedLocalPath(String(args.filePath ?? ''), deps);
      if (SECRET_FILE_RE.test(target)) throw new Error(`Refusing to read secret-sensitive file: ${path.basename(target)}`);
      const stat = fs.statSync(target);
      if (stat.size > MAX_IO_BYTES) throw new Error(`File exceeds ${MAX_IO_BYTES} byte limit.`);
      const content = fs.readFileSync(target, 'utf8');
      return { output: { filePath: target, bytes: stat.size, content }, summary: `Read ${path.basename(target)} (${stat.size} B)` };
    }
    case 'workspace_write_file': {
      assertLocalAllowed(deps);
      const target = resolveScopedLocalPath(String(args.filePath ?? ''), deps);
      if (SECRET_FILE_RE.test(target)) throw new Error(`Refusing to write secret-sensitive file: ${path.basename(target)}`);
      const content = String(args.content ?? '');
      if (Buffer.byteLength(content, 'utf8') > MAX_IO_BYTES) throw new Error(`Content exceeds ${MAX_IO_BYTES} byte limit.`);
      const before = fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : null;
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, content, 'utf8');
      const fileChange = computeComposerFileChange(target, before, content);
      const verb = fileChange.isNew ? 'Created' : 'Edited';
      const patchTooLarge = fileChange.patch.length > 8_000;
      return {
        output: {
          ok: true,
          filePath: target,
          bytes: Buffer.byteLength(content, 'utf8'),
          additions: fileChange.additions,
          deletions: fileChange.deletions,
          isNew: fileChange.isNew,
          ...(patchTooLarge
            ? { patchTruncated: true, patchChars: fileChange.patch.length }
            : { patch: fileChange.patch }),
        },
        fileChange,
        summary: `${verb} ${path.basename(target)} (+${fileChange.additions} -${fileChange.deletions})`,
      };
    }
    case 'workspace_run_command': {
      assertLocalAllowed(deps);
      const command = String(args.command ?? '').trim();
      if (!command) throw new Error('Command is empty.');
      const cwd = typeof args.cwd === 'string' && args.cwd.trim() ? path.resolve(args.cwd.trim()) : process.cwd();
      const { exitCode, output } = await new Promise<{ exitCode: number; output: string }>((resolve, reject) => {
        const child = spawn(command, { cwd, shell: true });
        let combined = '';
        let truncated = false;
        const append = (chunk: Buffer | string, prefix = '') => {
          const text = prefix + chunk.toString();
          deps.onOutput?.(text);
          if (combined.length < MAX_CMD_OUT) {
            const room = MAX_CMD_OUT - combined.length;
            combined += text.slice(0, room);
            if (text.length > room) truncated = true;
          } else {
            truncated = true;
          }
        };
        const timer = setTimeout(() => {
          child.kill('SIGTERM');
          append('\n[timeout after 30s]');
        }, 30_000);
        const onAbort = () => {
          child.kill('SIGTERM');
        };
        deps.signal?.addEventListener('abort', onAbort, { once: true });
        child.stdout?.on('data', (c: Buffer) => append(c));
        child.stderr?.on('data', (c: Buffer) => append(c, ''));
        child.on('error', (err) => {
          clearTimeout(timer);
          deps.signal?.removeEventListener('abort', onAbort);
          reject(err);
        });
        child.on('close', (code) => {
          clearTimeout(timer);
          deps.signal?.removeEventListener('abort', onAbort);
          if (truncated) combined += '\n[output truncated]';
          resolve({ exitCode: code ?? 0, output: combined });
        });
      });
      return {
        output: { cwd, exitCode, output },
        cwd,
        exitCode,
        summary: `exit ${exitCode}: ${command.slice(0, 60)}`,
      };
    }
    case 'git_status_diff': {
      assertLocalAllowed(deps);
      const cwd = path.resolve(String(args.repoPath ?? '').trim());
      const status = (await execAsync('git status -s', { cwd, timeout: 10_000 })).stdout.trim();
      const diffStat = (await execAsync('git diff --stat', { cwd, timeout: 10_000 })).stdout.trim();
      const log = (await execAsync('git log -n 5 --oneline', { cwd, timeout: 10_000 })).stdout.trim();
      return { output: { cwd, status, diffStat, log }, summary: `git status/diff for ${path.basename(cwd)}` };
    }
    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}
