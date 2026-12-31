import { fetchGitHubRepoSnapshot } from '../../github/github.js';
import { getGhToken } from '../../github/ghCli.js';
import { parseOwnerRepo } from '../../github/githubPowerOps.js';
import { runPullRequestGate } from '../../github/githubPrGate.js';
import { analyzeCiRunnerHardening } from '../../scanner/ci-containers/ciHardening.js';
import { runCustomRulesScan } from '../../scanner/sast/customRules.js';
import { runOsvLockfileAudit } from '../../scanner/supply-chain/osvAudit.js';
import { runPolyglotSastScan } from '../../scanner/sast/polyglotSast.js';
import { analyzeDependencyReachability } from '../../scanner/sast/reachability.js';
import { analyzeSupplyChainBehavior } from '../../scanner/supply-chain/supplyChainBehavior.js';
import { clearCliAuth, loadCliAuth } from '../auth/auth.js';
import { performBrowserLogin } from '../auth/browserLogin.js';
import { collectConfigFiles, collectSastSourceFiles } from '../commands/collect.js';

/**
 * Handles new power-user security suite slash commands inside the TUI,
 * keeping `tui.ts` well under the 1,000-line ceiling.
 * Returns `null` when `text` is not one of these commands.
 */
export async function runTuiSecuritySlashCommand(text: string): Promise<string | null> {
  const parts = text.trim().split(/\s+/);
  const cmd = (parts[0] ?? '').toLowerCase();
  const rest = parts.slice(1);

  if (cmd === '/pr-gate') {
    const repoArg = rest[0];
    const prNum = Number(rest[1]);
    const dryRun = rest.includes('--dry-run');
    if (!repoArg || !Number.isInteger(prNum) || prNum < 1) {
      return 'Usage: /pr-gate <owner/repo|github-url> <pr#> [--dry-run]';
    }
    const token = process.env.GITHUB_TOKEN?.trim() || getGhToken();
    if (!token) return 'GitHub token required (`gh auth login` or GITHUB_TOKEN).';
    const { owner, repo } = parseOwnerRepo(repoArg);
    const res = await runPullRequestGate({ owner, repo, prNumber: prNum, token, dryRun });
    return [
      `PR Gate ${res.evaluation.conclusion.toUpperCase()}${dryRun ? ' (dry-run)' : ''} — ${owner}/${repo}#${prNum}`,
      `  Scan ID: ${res.scanId} · PR-introduced: ${res.evaluation.prIntroduced.length} · Pre-existing: ${res.evaluation.preExisting.length}`,
      `  Coverage: ${res.evaluation.coverageLine}`,
      res.checkRun ? `  Check Run: ${res.checkRun.htmlUrl}` : '',
      res.comment ? `  PR Comment: ${res.comment.htmlUrl} (${res.comment.updated ? 'updated' : 'created'})` : '',
    ].filter(Boolean).join('\n');
  }

  if (cmd === '/reachability') {
    const target = rest[0] || '.';
    const isRemote = /^https:\/\/github\.com\//.test(target);
    const token = process.env.GITHUB_TOKEN?.trim() || getGhToken() || undefined;
    const lockFiles = isRemote ? (await fetchGitHubRepoSnapshot(target, token)).files : await collectConfigFiles(target);
    const sourceFiles = isRemote ? lockFiles : await collectSastSourceFiles(target).catch(() => []);
    const osv = await runOsvLockfileAudit(lockFiles);
    const report = analyzeDependencyReachability(sourceFiles, osv.findings);
    const lines = report.results.slice(0, 12).map((r) => `  [${r.status.toUpperCase()}] ${r.packageName}@${r.version} — ${r.reason}`);
    return [`Reachability (${report.filesAnalyzed} files): ${report.reachable} reachable · ${report.imported} imported · ${report.unreachable} unreachable · ${report.unknown} unknown`, ...lines].join('\n');
  }

  if (cmd === '/supply-chain') {
    const target = rest[0] || '.';
    const isRemote = /^https:\/\/github\.com\//.test(target);
    const token = process.env.GITHUB_TOKEN?.trim() || getGhToken() || undefined;
    const files = isRemote
      ? (await fetchGitHubRepoSnapshot(target, token)).files
      : [...(await collectConfigFiles(target).catch(() => [])), ...(await collectSastSourceFiles(target).catch(() => []))];
    const report = analyzeSupplyChainBehavior(files);
    const lines = report.findings.slice(0, 12).map((f) => `  [${f.severity.toUpperCase()}] ${f.ruleId} ${f.filePath}:${f.line} — ${f.title}`);
    return [`Supply-Chain Behavior: ${report.findings.length} finding(s) (typosquats=${report.summary.typosquats}, scripts=${report.summary.installScripts}, obfuscation=${report.summary.obfuscation})`, ...lines].join('\n');
  }

  if (cmd === '/polyglot-sast') {
    const target = rest[0] || '.';
    const isRemote = /^https:\/\/github\.com\//.test(target);
    const token = process.env.GITHUB_TOKEN?.trim() || getGhToken() || undefined;
    const files = isRemote ? (await fetchGitHubRepoSnapshot(target, token)).files : await collectSastSourceFiles(target);
    const report = runPolyglotSastScan(files);
    const langs = Object.entries(report.languagesScanned).map(([k, v]) => `${k}=${v}`).join(', ') || 'none';
    const lines = report.findings.slice(0, 12).map((f) => `  [${f.severity.toUpperCase()}] ${f.ruleId} ${f.filePath}:${f.line} — ${f.title}`);
    return [`Polyglot SAST (${report.filesScanned} files: ${langs}): ${report.findings.length} finding(s)`, ...lines].join('\n');
  }

  if (cmd === '/rules') {
    const target = rest[0] || '.';
    const isRemote = /^https:\/\/github\.com\//.test(target);
    const token = process.env.GITHUB_TOKEN?.trim() || getGhToken() || undefined;
    const files = isRemote
      ? (await fetchGitHubRepoSnapshot(target, token)).files
      : [...(await collectConfigFiles(target).catch(() => [])), ...(await collectSastSourceFiles(target).catch(() => []))];
    const report = runCustomRulesScan(files);
    const lines = [
      ...report.warnings.map((w) => `  [WARN] ${w}`),
      ...report.findings.slice(0, 12).map((f) => `  [${f.severity.toUpperCase()}] ${f.ruleId} ${f.filePath}:${f.line} — ${f.title}`),
    ];
    return [`Custom Rules (.gateloom/rules.yml): ${report.rulesLoaded} rule(s), ${report.filesEvaluated} files, ${report.findings.length} finding(s)`, ...lines].join('\n');
  }

  if (cmd === '/ci-harden') {
    const target = rest[0] || '.';
    const isRemote = /^https:\/\/github\.com\//.test(target);
    const token = process.env.GITHUB_TOKEN?.trim() || getGhToken() || undefined;
    const files = isRemote ? (await fetchGitHubRepoSnapshot(target, token)).files : await collectConfigFiles(target);
    const report = analyzeCiRunnerHardening(files);
    const lines = report.findings.slice(0, 12).map((f) => `  [${f.severity.toUpperCase()}] ${f.ruleId} ${f.filePath}:${f.line} — ${f.title}`);
    return [`CI Runner Hardening (${report.workflowsScanned} workflows): ${report.findings.length} finding(s)`, ...lines, '', report.hardenRunnerSnippet].join('\n');
  }

  if (cmd === '/login') {
    const serverUrl = (rest[0] || process.env.GATELOOM_URL || 'http://localhost:8787').replace(/\/$/, '');
    const existing = loadCliAuth();
    if (existing && rest.length === 0) {
      return `Already signed in to ${existing.serverUrl} (saved ${existing.savedAt}).\nRun \`/login ${serverUrl}\` to re-authenticate or \`/logout\` to sign out.`;
    }
    const res = await performBrowserLogin(serverUrl);
    return `✓ Signed in to ${res.serverUrl} as ${res.user.login ?? res.user.email ?? 'user'} (${res.user.role ?? 'user'}).\nSaved credentials (0600): ${res.savedPath}\nCLI, TUI, and AI agents on this machine now share this account.`;
  }

  if (cmd === '/logout') {
    return clearCliAuth() ? 'Cleared saved CLI/TUI session token.' : 'No saved CLI/TUI session token found.';
  }

  return null;
}
