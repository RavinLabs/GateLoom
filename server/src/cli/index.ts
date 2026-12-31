#!/usr/bin/env node
import './silenceSqliteWarning.js';
import '../env.js';
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { scanUrlSecurityHeaders } from '../browser/browserScanner.js';
import { resolveProviderConfig } from '../config.js';
import { fetchGitHubRepoSnapshot } from '../github/github.js';
import type { RepoCoverageSummary } from '../scanner/sast/appSecurityCode.js';
import { buildSarifReport } from '../scanner/posture/sarif.js';
import { runRuntimeSurfaceProbe } from '../scanner/posture/runtimeCspm.js';
import { scanContainerImage } from '../scanner/ci-containers/containerImageScan.js';
import { parseOwnerRepo } from '../github/githubPowerOps.js';
import { runPullRequestGate } from '../github/githubPrGate.js';
import { runOsvLockfileAudit } from '../scanner/supply-chain/osvAudit.js';
import { analyzeDependencyReachability } from '../scanner/sast/reachability.js';
import { analyzeSupplyChainBehavior } from '../scanner/supply-chain/supplyChainBehavior.js';
import { runPolyglotSastScan } from '../scanner/sast/polyglotSast.js';
import { runCustomRulesScan } from '../scanner/sast/customRules.js';
import { analyzeCiRunnerHardening } from '../scanner/ci-containers/ciHardening.js';
import { inspectNpmTarball } from '../scanner/supply-chain/tarballInspector.js';
import { runAstSastScan } from '../scanner/sast/astSast.js';
import { getGhStatus, getGhToken } from '../github/ghCli.js';
import { executeScanPipeline } from '../core/pipeline.js';
import { RunStore } from '../core/store.js';
import type { ScannedFileInput, ScanRun } from '../types.js';
import { app } from '../app.js';
import { CliUsageError, defaultServerUrl, parseArgs, USAGE, type CliArgs } from './commands/args.js';
import { collectConfigFiles, collectSastSourceFiles } from './commands/collect.js';
import { applyPatchesToWorkspace, formatApplyResults, undoAppliedPatches } from './commands/apply.js';
import { clearCliAuth, saveCliAuth } from './auth/auth.js';
import { performBrowserLogin } from './auth/browserLogin.js';
import {
  CliClientError,
  fetchHealth,
  remoteDownload,
  remoteHistory,
  remoteScan,
  remoteScanById,
} from './commands/client.js';
import { hasHighSeverity, renderScanSummary } from './commands/render.js';
import { runChatTui } from './tui/tui.js';
function readCliVersion(): string {
  try {
    const pkg = JSON.parse(fs.readFileSync(new URL('../../../package.json', import.meta.url), 'utf8')) as { version?: string };
    return pkg.version ?? 'unknown';
  } catch {
    return 'unknown';
  }
}
const store = new RunStore();
function printJson(value: unknown): void {
  process.stdout.write(JSON.stringify(value, null, 2) + '\n');
}
async function resolveLocalInputs(target: string): Promise<{
  inputs: ScannedFileInput[];
  sourceRef: string;
  sourceType: ScanRun['sourceType'];
  coverage?: RepoCoverageSummary;
}> {
  if (/^https:\/\/github\.com\//.test(target)) {
    const token = process.env.GITHUB_TOKEN?.trim() || getGhToken() || undefined;
    const snapshot = await fetchGitHubRepoSnapshot(target, token);
    return { inputs: snapshot.files, sourceRef: target, sourceType: 'github', coverage: snapshot.coverage };
  }
  return { inputs: await collectConfigFiles(target), sourceRef: target, sourceType: 'local' };
}
async function doScan(args: CliArgs): Promise<number> {
  const target = args.positional[0];
  if (!target) throw new CliUsageError('scan requires a target: local path or GitHub URL.');
  const useServer = Boolean(args.server || process.env.GATELOOM_URL) || args.positional.includes('--remote');
  let run: ScanRun;
  if (useServer) {
    const base = defaultServerUrl(args);
    const payload = /^https:\/\/github\.com\//.test(target)
      ? { repoUrl: target }
      : { files: await collectConfigFiles(target) };
    run = await remoteScan(base, payload);
  } else {
    const { inputs, sourceRef, sourceType, coverage } = await resolveLocalInputs(target);
    run = await executeScanPipeline(sourceType, sourceRef, inputs, resolveProviderConfig(), {
      sessionId: `cli-${crypto.randomUUID()}`,
      coverage,
    });
    store.save(run);
  }
  if (args.tui) {
    await runChatTui({ store, initialRun: run });
    return 0;
  }
  if (args.json) printJson(run);
  else process.stdout.write(renderScanSummary(run) + '\n');
  return hasHighSeverity(run) ? 1 : 0;
}
async function doHistory(args: CliArgs): Promise<number> {
  const useServer = Boolean(args.server || process.env.GATELOOM_URL);
  const items = useServer ? await remoteHistory(defaultServerUrl(args)) : store.list();
  const sliced = items.slice(0, args.limit);
  if (args.json) {
    printJson(sliced);
  } else if (sliced.length === 0) {
    process.stdout.write('No scans yet. Run: gateloom scan <path|github-url>\n');
  } else {
    for (const s of sliced) {
      process.stdout.write(
        `${s.id}  ${s.createdAt}  ${s.sourceType} ${s.sourceRef}  findings=${s.summary.totalFindings} fixed=${s.summary.fixedVerified} manual=${s.summary.manualReview}\n`
      );
    }
  }
  return 0;
}
async function doShow(args: CliArgs): Promise<number> {
  const id = args.positional[0];
  if (!id) throw new CliUsageError('show requires a scan id. Run `gateloom history` to list ids.');
  const useServer = Boolean(args.server || process.env.GATELOOM_URL);
  const run = useServer ? await remoteScanById(defaultServerUrl(args), id) : store.get(id);
  if (!run) throw new Error(`Scan not found: ${id}`);
  if (args.json) printJson(run);
  else process.stdout.write(renderScanSummary(run) + '\n');
  return 0;
}
async function doExport(args: CliArgs): Promise<number> {
  const [kind, id] = args.positional;
  if ((kind !== 'diff' && kind !== 'audit' && kind !== 'sarif') || !id) {
    throw new CliUsageError('export requires: gateloom export <diff|audit|sarif> <scan-id> -o <file>');
  }
  const useServer = Boolean(args.server || process.env.GATELOOM_URL);
  let content: string;
  if (useServer && kind !== 'sarif') {
    content = await remoteDownload(defaultServerUrl(args), id, kind);
  } else {
    const run = store.get(id);
    if (!run) throw new Error(`Scan not found: ${id}`);
    content =
      kind === 'diff'
        ? run.combinedDiff || '# No auto-applied verified patches for this scan.\n'
        : kind === 'sarif'
          ? JSON.stringify(buildSarifReport(run), null, 2)
          : JSON.stringify(
              {
                runId: run.id,
                sourceType: run.sourceType,
                sourceRef: run.sourceRef,
                llmMode: run.llmMode,
                auditChainValid: run.auditChainValid,
                summary: run.summary,
                auditTrail: run.auditTrail,
              },
              null,
              2
            );
  }
  if (args.out) {
    fs.writeFileSync(args.out, content, 'utf8');
    process.stdout.write(`Wrote ${content.length} bytes to ${args.out}\n`);
  } else {
    process.stdout.write(content);
  }
  return 0;
}
function gitVersion(): string {
  const res = spawnSync('git', ['--version'], { encoding: 'utf8' });
  return res.status === 0 ? (res.stdout ?? '').trim() : 'not found on PATH';
}
async function doDoctor(args: CliArgs): Promise<number> {
  const provider = resolveProviderConfig();
  let serverHealth: unknown = 'not checked (no --server / GATELOOM_URL)';
  if (args.server || process.env.GATELOOM_URL) {
    try {
      serverHealth = await fetchHealth(defaultServerUrl(args));
    } catch (err) {
      serverHealth = `unreachable: ${err instanceof Error ? err.message : String(err)}`;
    }
  }
  const gh = getGhStatus();
  const report = {
    node: process.version,
    platform: `${process.platform}/${process.arch}`,
    git: gitVersion(),
    gh: gh.available ? `${gh.version ?? 'gh'} (${gh.detail})` : gh.detail,
    llmMode: provider.mode,
    llmModel: provider.mode === 'live_llm' ? provider.model : 'none (deterministic fallback)',
    server: serverHealth,
  };
  if (args.json) printJson(report);
  else {
    process.stdout.write(
      `GateLoom doctor\n  Node:     ${report.node}\n  Platform: ${report.platform}\n  git:      ${report.git}\n  gh:       ${report.gh}\n  LLM:      ${report.llmMode} (${report.llmModel})\n  Server:   ${typeof serverHealth === 'string' ? serverHealth : 'reachable'}\n`
    );
  }
  return 0;
}
async function main(): Promise<number> {
  let args: CliArgs;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (err) {
    process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n\n${USAGE}\n`);
    return 2;
  }
  if (args.help || args.command === 'help') {
    process.stdout.write(USAGE + '\n');
    return 0;
  }
  if (args.command === 'version') {
    process.stdout.write(`gateloom v${readCliVersion()}\n`);
    return 0;
  }
  try {
    switch (args.command) {
      case 'scan':
        return await doScan(args);
      case 'header-scan': {
        const targetUrl = args.positional[0];
        if (!targetUrl) throw new CliUsageError('header-scan requires a URL (e.g. `gateloom header-scan https://example.com`).');
        const report = await scanUrlSecurityHeaders(targetUrl);
        if (args.json) {
          printJson(report);
        } else {
          process.stdout.write(`GateLoom Header Audit: ${report.finalUrl}\n`);
          process.stdout.write(`Grade: ${report.grade} (${report.score}/100) · HTTP ${report.statusCode} · ${report.durationMs}ms · HTTPS: ${report.https ? 'yes' : 'no'}\n\n`);
          for (const check of report.checks) {
            const tag = check.status === 'pass' ? '[PASS]' : check.status === 'warn' ? '[WARN]' : '[FAIL]';
            process.stdout.write(`  ${tag} ${check.label}: ${check.detail}\n`);
            if (check.status !== 'pass' && check.remediation) {
              process.stdout.write(`         Fix: ${check.remediation}\n`);
            }
          }
        }
        return report.checks.some((c) => c.status === 'fail') ? 1 : 0;
      }
      case 'runtime-probe': {
        const targetUrl = args.positional[0];
        if (!targetUrl) throw new CliUsageError('runtime-probe requires a URL (e.g. `gateloom runtime-probe https://example.com`).');
        const report = await runRuntimeSurfaceProbe(targetUrl);
        if (args.json) {
          printJson(report);
        } else {
          process.stdout.write(`GateLoom Runtime Surface Probe: ${report.targetUrl}\n`);
          process.stdout.write(`Grade: ${report.grade} (${report.score}/100) · HTTPS: ${report.https ? 'yes' : 'no'} · ${report.durationMs}ms\n`);
          process.stdout.write(`Scope: ${report.honestScope}\n\n`);
          for (const ep of report.exposedEndpoints) {
            process.stdout.write(`  [${ep.exposed ? 'EXPOSED' : 'OK     '}] ${ep.path} (HTTP ${ep.status ?? 'err'}) — ${ep.label}\n`);
          }
        }
        return report.exposedEndpoints.some((e) => e.exposed) ? 1 : 0;
      }
      case 'image-scan': {
        const image = args.positional[0];
        if (!image) throw new CliUsageError('image-scan requires a container image (e.g. `gateloom image-scan node:22-alpine`).');
        const report = scanContainerImage(image);
        if (args.json) {
          printJson(report);
        } else {
          process.stdout.write(`GateLoom Image Scan: ${report.image} (engine: ${report.engine})\n`);
          process.stdout.write(`Scope: ${report.honestScope}\n\n`);
          if (report.findings.length === 0) {
            process.stdout.write('  No findings reported.\n');
          } else {
            for (const f of report.findings) {
              process.stdout.write(`  [${f.severity.toUpperCase()}] ${f.ruleId}: ${f.title}\n`);
            }
          }
        }
        return report.findings.some((f) => f.severity === 'critical' || f.severity === 'high') ? 1 : 0;
      }
      case 'ci-harden': {
        const target = args.positional[0];
        if (!target) throw new CliUsageError('ci-harden requires a local path or GitHub URL.');
        const isRemote = /^https:\/\/github\.com\//.test(target);
        const files = isRemote
          ? (await fetchGitHubRepoSnapshot(target, process.env.GITHUB_TOKEN?.trim() || getGhToken() || undefined)).files
          : await collectConfigFiles(target);
        const report = analyzeCiRunnerHardening(files);
        if (args.json) {
          printJson(report);
        } else {
          process.stdout.write(`GateLoom CI Runner Hardening: ${target} (${report.workflowsScanned} workflow(s), ${report.findings.length} finding(s))\n`);
          for (const f of report.findings) process.stdout.write(`  [${f.severity.toUpperCase()}] ${f.ruleId} ${f.filePath}:${f.line} — ${f.title}\n`);
          process.stdout.write(`\n${report.hardenRunnerSnippet}\n`);
        }
        return report.findings.some((f) => f.severity === 'critical' || f.severity === 'high') ? 1 : 0;
      }
      case 'sast': {
        const target = args.positional[0];
        if (!target) throw new CliUsageError('sast requires a local path or GitHub URL.');
        const isRemote = /^https:\/\/github\.com\//.test(target);
        const inputs = isRemote
          ? (await resolveLocalInputs(target)).inputs
          : await collectSastSourceFiles(target);
        const sourceRef = target;
        const findings = runAstSastScan(inputs);
        if (args.json) {
          printJson({ target: sourceRef, filesScanned: inputs.length, findingsCount: findings.length, findings });
        } else {
          process.stdout.write(`GateLoom AST SAST: ${sourceRef} (${inputs.length} file(s) scanned)\n`);
          if (findings.length === 0) {
            process.stdout.write('  No AST/taint findings reported.\n');
          } else {
            for (const f of findings) {
              process.stdout.write(`  [${f.severity.toUpperCase()}] ${f.ruleId} ${f.filePath}:${f.line} — ${f.title}\n`);
            }
          }
        }
        return findings.some((f) => f.severity === 'critical' || f.severity === 'high') ? 1 : 0;
      }
      case 'pr-gate': {
        const repoArg = args.positional[0];
        const prNumRaw = args.positional[1];
        const prNumber = Number(prNumRaw);
        if (!repoArg || !Number.isInteger(prNumber) || prNumber < 1) {
          throw new CliUsageError('pr-gate requires <owner/repo|github-url> and <pr-number>.');
        }
        const token = process.env.GITHUB_TOKEN?.trim() || getGhToken();
        if (!token) throw new Error('GitHub token required (GITHUB_TOKEN env or `gh auth login`).');
        const { owner, repo } = parseOwnerRepo(repoArg);
        const result = await runPullRequestGate({
          owner,
          repo,
          prNumber,
          token,
          failOn: args.failOn,
          dryRun: args.dryRun,
        });
        if (args.json) {
          printJson(result);
        } else {
          process.stdout.write(
            `GateLoom PR Gate: ${owner}/${repo}#${prNumber} — ${result.evaluation.conclusion.toUpperCase()}${result.dryRun ? ' (dry-run)' : ''}\n` +
            `  Scan ID:        ${result.scanId}\n` +
            `  PR-introduced:  ${result.evaluation.prIntroduced.length}\n` +
            `  Pre-existing:   ${result.evaluation.preExisting.length}\n` +
            `  Annotations:    ${result.evaluation.annotations.length}\n` +
            `  Coverage:       ${result.evaluation.coverageLine}\n` +
            (result.checkRun ? `  Check Run:      ${result.checkRun.htmlUrl}\n` : '') +
            (result.comment ? `  PR Comment:     ${result.comment.htmlUrl} (${result.comment.updated ? 'updated' : 'created'})\n` : ''),
          );
        }
        return result.evaluation.conclusion === 'failure' ? 1 : 0;
      }
      case 'reachability': {
        const target = args.positional[0];
        if (!target) throw new CliUsageError('reachability requires a local path or GitHub URL.');
        const isRemote = /^https:\/\/github\.com\//.test(target);
        let lockFiles;
        let sourceFiles;
        if (isRemote) {
          const token = process.env.GITHUB_TOKEN?.trim() || getGhToken() || undefined;
          const snapshot = await fetchGitHubRepoSnapshot(target, token);
          lockFiles = snapshot.files;
          sourceFiles = snapshot.files;
        } else {
          lockFiles = await collectConfigFiles(target);
          sourceFiles = await collectSastSourceFiles(target).catch(() => []);
        }
        const osv = await runOsvLockfileAudit(lockFiles);
        const report = analyzeDependencyReachability(sourceFiles, osv.findings);
        if (args.json) {
          printJson(report);
        } else {
          process.stdout.write(
            `GateLoom Dependency Reachability: ${target}\n` +
            `  Source files analyzed: ${report.filesAnalyzed} (${report.importsFound} imports)\n` +
            `  CVEs checked:          ${report.totalCves}\n` +
            `  Reachable:             ${report.reachable}\n` +
            `  Imported (unverified): ${report.imported}\n` +
            `  Unreachable (direct):  ${report.unreachable}\n` +
            `  Unknown:               ${report.unknown}\n`,
          );
          for (const r of report.results) {
            process.stdout.write(`  [${r.status.toUpperCase()}] ${r.packageName}@${r.version} — ${r.reason}\n`);
          }
        }
        return report.reachable > 0 ? 1 : 0;
      }
      case 'supply-chain': {
        const target = args.positional[0];
        if (!target) throw new CliUsageError('supply-chain requires a local path or GitHub URL.');
        const isRemote = /^https:\/\/github\.com\//.test(target);
        let files;
        if (isRemote) {
          const token = process.env.GITHUB_TOKEN?.trim() || getGhToken() || undefined;
          files = (await fetchGitHubRepoSnapshot(target, token)).files;
        } else {
          const manifests = await collectConfigFiles(target).catch(() => []);
          const sources = await collectSastSourceFiles(target).catch(() => []);
          files = [...manifests, ...sources];
        }
        const report = analyzeSupplyChainBehavior(files);
        if (args.json) {
          printJson(report);
        } else {
          process.stdout.write(
            `GateLoom Supply-Chain Behavior: ${target}\n` +
            `  Manifests: ${report.manifestsChecked} · Packages: ${report.packagesEvaluated} · Source files: ${report.sourceFilesChecked}\n` +
            `  Findings:  ${report.findings.length} (typosquats=${report.summary.typosquats}, scripts=${report.summary.installScripts}, untrusted=${report.summary.untrustedSources}, obfuscation=${report.summary.obfuscation}, exfil=${report.summary.exfiltration})\n`,
          );
          for (const f of report.findings) {
            process.stdout.write(`  [${f.severity.toUpperCase()}] ${f.ruleId} ${f.filePath}:${f.line} — ${f.title}\n`);
          }
        }
        return report.findings.some((f) => f.severity === 'critical' || f.severity === 'high') ? 1 : 0;
      }
      case 'ci-harden': {
        const target = args.positional[0];
        if (!target) throw new CliUsageError('ci-harden requires a local path or GitHub URL.');
        const isRemote = /^https:\/\/github\.com\//.test(target);
        const files = isRemote
          ? (await fetchGitHubRepoSnapshot(target, process.env.GITHUB_TOKEN?.trim() || getGhToken() || undefined)).files
          : await collectConfigFiles(target);
        const report = analyzeCiRunnerHardening(files);
        if (args.json) {
          printJson(report);
        } else {
          process.stdout.write(`GateLoom CI Runner Hardening: ${target} (${report.workflowsScanned} workflow(s), ${report.findings.length} finding(s))\n`);
          for (const f of report.findings) process.stdout.write(`  [${f.severity.toUpperCase()}] ${f.ruleId} ${f.filePath}:${f.line} — ${f.title}\n`);
          process.stdout.write(`\n${report.hardenRunnerSnippet}\n`);
        }
        return report.findings.some((f) => f.severity === 'critical' || f.severity === 'high') ? 1 : 0;
      }
      case 'polyglot-sast': {
        const target = args.positional[0];
        if (!target) throw new CliUsageError('polyglot-sast requires a local path or GitHub URL.');
        const isRemote = /^https:\/\/github\.com\//.test(target);
        const files = isRemote
          ? (await fetchGitHubRepoSnapshot(target, process.env.GITHUB_TOKEN?.trim() || getGhToken() || undefined)).files
          : await collectSastSourceFiles(target);
        const report = runPolyglotSastScan(files);
        if (args.json) {
          printJson(report);
        } else {
          const langs = Object.entries(report.languagesScanned).map(([k, v]) => `${k}=${v}`).join(', ') || 'none';
          process.stdout.write(`GateLoom Polyglot SAST: ${target} (${report.filesScanned} file(s): ${langs})\n`);
          for (const f of report.findings) {
            process.stdout.write(`  [${f.severity.toUpperCase()}] ${f.ruleId} ${f.filePath}:${f.line} — ${f.title}\n`);
          }
        }
        return report.findings.some((f) => f.severity === 'critical' || f.severity === 'high') ? 1 : 0;
      }
      case 'rules': {
        const target = args.positional[0];
        if (!target) throw new CliUsageError('rules requires a local path or GitHub URL.');
        const isRemote = /^https:\/\/github\.com\//.test(target);
        let files;
        if (isRemote) {
          const token = process.env.GITHUB_TOKEN?.trim() || getGhToken() || undefined;
          files = (await fetchGitHubRepoSnapshot(target, token)).files;
        } else {
          const manifests = await collectConfigFiles(target).catch(() => []);
          const sources = await collectSastSourceFiles(target).catch(() => []);
          files = [...manifests, ...sources];
        }
        const report = runCustomRulesScan(files);
        if (args.json) {
          printJson(report);
        } else {
          process.stdout.write(`GateLoom Custom Rules: ${target} (${report.rulesLoaded} rule(s), ${report.filesEvaluated} file(s), ${report.findings.length} finding(s))\n`);
          for (const w of report.warnings) process.stdout.write(`  [WARN] ${w}\n`);
          for (const f of report.findings) process.stdout.write(`  [${f.severity.toUpperCase()}] ${f.ruleId} ${f.filePath}:${f.line} — ${f.title}\n`);
        }
        return report.findings.some((f) => f.severity === 'critical' || f.severity === 'high') ? 1 : 0;
      }
      case 'ci-harden': {
        const target = args.positional[0];
        if (!target) throw new CliUsageError('ci-harden requires a local path or GitHub URL.');
        const isRemote = /^https:\/\/github\.com\//.test(target);
        const files = isRemote
          ? (await fetchGitHubRepoSnapshot(target, process.env.GITHUB_TOKEN?.trim() || getGhToken() || undefined)).files
          : await collectConfigFiles(target);
        const report = analyzeCiRunnerHardening(files);
        if (args.json) {
          printJson(report);
        } else {
          process.stdout.write(`GateLoom CI Runner Hardening: ${target} (${report.workflowsScanned} workflow(s), ${report.findings.length} finding(s))\n`);
          for (const f of report.findings) process.stdout.write(`  [${f.severity.toUpperCase()}] ${f.ruleId} ${f.filePath}:${f.line} — ${f.title}\n`);
          process.stdout.write(`\n${report.hardenRunnerSnippet}\n`);
        }
        return report.findings.some((f) => f.severity === 'critical' || f.severity === 'high') ? 1 : 0;
      }
      case 'inspect-tarball': {
        const pkg = args.positional[0];
        const ver = args.positional[1] || 'latest';
        if (!pkg) throw new CliUsageError('inspect-tarball requires an npm package name.');
        const report = await inspectNpmTarball(pkg, ver);
        if (args.json) {
          printJson(report);
        } else {
          process.stdout.write(
            `GateLoom Tarball Inspection: ${report.packageName}@${report.version}\n` +
            `  Archive:  ${report.compressedBytes} bytes compressed · ${report.entriesInspected} text entries${report.truncated ? ' (truncated)' : ''}\n` +
            `  Findings: ${report.findings.length}\n`,
          );
          for (const f of report.findings) process.stdout.write(`  [${f.severity.toUpperCase()}] ${f.ruleId} ${f.filePath}:${f.line} — ${f.title}\n`);
        }
        return report.findings.some((f) => f.severity === 'critical' || f.severity === 'high') ? 1 : 0;
      }
      case 'history':
        return await doHistory(args);
      case 'show':
        return await doShow(args);
      case 'export':
        return await doExport(args);
      case 'apply':
      case 'undo': {
        const scanId = args.positional[0];
        if (!scanId) throw new CliUsageError(`${args.command} requires a scan id. Run \`gateloom history\`.`);
        const run = store.get(scanId);
        if (!run) throw new Error(`Scan not found in local history: ${scanId}`);
        const rootArg = args.path ?? args.positional[1];
        const root = rootArg ?? (run.sourceRef.startsWith('local:') ? run.sourceRef.slice('local:'.length) : '.');
        const results =
          args.command === 'apply'
            ? applyPatchesToWorkspace(run, root)
            : undoAppliedPatches(run, root);
        if (args.json) printJson(results);
        else process.stdout.write(formatApplyResults(results) + '\n');
        return results.some((r) => r.status === 'skipped_changed') ? 1 : 0;
      }
      case 'tui': {
        await runChatTui({ store });
        return 0;
      }
      case 'update': {
        const { runTerminalUpdate } = await import('./commands/update.js');
        const summary = await runTerminalUpdate((line) => {
          process.stdout.write(`${line}\n`);
        });
        process.stdout.write(`\n${summary}\n`);
        return 0;
      }
      case 'doctor':
        return await doDoctor(args);
      case 'login': {
        const serverUrl = defaultServerUrl(args);
        const token = args.token ?? process.env.GATELOOM_TOKEN ?? '';
        if (!token.trim()) {
          process.stdout.write(`Opening browser to sign in at ${serverUrl}…\n`);
          const res = await performBrowserLogin(serverUrl, {
            onUrl: (url) => {
              process.stdout.write(`If your browser does not open automatically, visit:\n  ${url}\n\nWaiting for login…\n`);
            },
          });
          process.stdout.write(
            `✓ Logged in to ${res.serverUrl} as ${res.user.login ?? res.user.email ?? 'user'} (${res.user.role ?? 'user'}).\n` +
            `  Saved credentials (0600): ${res.savedPath}\n` +
            `  CLI, TUI, and AI agents on this machine now share this account.\n`,
          );
          return 0;
        }
        const meRes = await fetch(new URL('/api/auth/me', serverUrl.replace(/\/$/, '') + '/'), {
          headers: { Authorization: `Bearer ${token.trim()}` },
          signal: AbortSignal.timeout(10_000),
        });
        const me = (await meRes.json().catch(() => ({}))) as { authenticated?: boolean; user?: { login?: string; role?: string } };
        if (!meRes.ok || !me.authenticated || !me.user) {
          throw new CliClientError('Token rejected by server. Verify your session token and --server URL.');
        }
        const savedPath = saveCliAuth(serverUrl, token);
        process.stdout.write(`Logged in to ${serverUrl} as ${me.user.login ?? 'user'} (${me.user.role ?? 'user'}).\nSaved credentials (0600): ${savedPath}\n`);
        return 0;
      }
      case 'logout': {
        const removed = clearCliAuth();
        process.stdout.write(removed ? 'Cleared saved CLI session token.\n' : 'No saved CLI session token found.\n');
        return 0;
      }
      case 'serve': {
        const portFlag = args.positional.find((p) => p.startsWith('--port='));
        const port = portFlag ? Number(portFlag.slice('--port='.length)) : Number(process.env.PORT ?? 8787);
        app.listen(port, '0.0.0.0', () =>
          process.stdout.write(`GateLoom server on http://localhost:${port}\n`)
        );
        return 0;
      }
      default:
        process.stdout.write(USAGE + '\n');
        return 0;
    }
  } catch (err) {
    if (err instanceof CliUsageError) {
      process.stderr.write(`${err.message}\n\n${USAGE}\n`);
      return 2;
    }
    if (err instanceof CliClientError) {
      process.stderr.write(`Error: ${err.message}\n`);
      return 1;
    }
    process.stderr.write(`Error: ${err instanceof Error ? err.message : String(err)}\n`);
    return 1;
  }
}
main().then((code) => {
  process.exitCode = code;
});
