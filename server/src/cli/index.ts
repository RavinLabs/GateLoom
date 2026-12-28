#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { resolveProviderConfig } from '../config.js';
import { DEMO_PRESETS } from '../demos.js';
import { fetchGitHubConfigs } from '../github.js';
import { executeScanPipeline } from '../pipeline.js';
import { RunStore } from '../store.js';
import type { ScannedFileInput, ScanRun } from '../types.js';
import { app } from '../app.js';
import { CliUsageError, defaultServerUrl, parseArgs, USAGE, type CliArgs } from './args.js';
import { collectConfigFiles } from './collect.js';
import {
  CliClientError,
  fetchHealth,
  remoteDownload,
  remoteHistory,
  remoteScan,
  remoteScanById,
} from './client.js';
import { hasHighSeverity, renderScanSummary } from './render.js';
import { runTui } from './tui.js';

const store = new RunStore();

function printJson(value: unknown): void {
  process.stdout.write(JSON.stringify(value, null, 2) + '\n');
}

async function resolveLocalInputs(target: string): Promise<{ inputs: ScannedFileInput[]; sourceRef: string }> {
  if (target.startsWith('demo:')) {
    const id = target.slice('demo:'.length);
    const preset = DEMO_PRESETS.find((d) => d.id === id);
    if (!preset) throw new CliUsageError(`Unknown demo "${id}". Run \`gateloom demos\`.`);
    return { inputs: preset.files, sourceRef: preset.id };
  }
  const bare = DEMO_PRESETS.find((d) => d.id === target);
  if (bare) return { inputs: bare.files, sourceRef: bare.id };
  if (/^https:\/\/github\.com\//.test(target)) {
    return { inputs: await fetchGitHubConfigs(target), sourceRef: target };
  }
  return { inputs: await collectConfigFiles(target), sourceRef: target };
}

async function doScan(args: CliArgs): Promise<number> {
  const target = args.positional[0];
  if (!target) throw new CliUsageError('scan requires a target: path, GitHub URL, or demo:<id>.');

  const useServer = Boolean(args.server || process.env.GATELOOM_URL) || args.positional.includes('--remote');
  let run: ScanRun;

  if (useServer) {
    const base = defaultServerUrl(args);
    const payload = target.startsWith('demo:') || DEMO_PRESETS.some((d) => d.id === target)
      ? { demoId: target.replace(/^demo:/, '') }
      : /^https:\/\/github\.com\//.test(target)
        ? { repoUrl: target }
        : { files: await collectConfigFiles(target) };
    run = await remoteScan(base, payload);
  } else {
    const { inputs, sourceRef } = await resolveLocalInputs(target);
    run = await executeScanPipeline('paste', sourceRef, inputs, resolveProviderConfig());
    store.save(run);
  }

  if (args.tui) {
    await runTui(run);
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
    process.stdout.write('No scans yet. Run: gateloom scan demo:cross-file-secret-leak\n');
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
  if ((kind !== 'diff' && kind !== 'audit') || !id) {
    throw new CliUsageError('export requires: gateloom export <diff|audit> <scan-id> -o <file>');
  }
  const useServer = Boolean(args.server || process.env.GATELOOM_URL);
  let content: string;
  if (useServer) {
    content = await remoteDownload(defaultServerUrl(args), id, kind);
  } else {
    const run = store.get(id);
    if (!run) throw new Error(`Scan not found: ${id}`);
    content =
      kind === 'diff'
        ? run.combinedDiff || '# No auto-applied verified patches for this scan.\n'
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
  const report = {
    node: process.version,
    platform: `${process.platform}/${process.arch}`,
    git: gitVersion(),
    llmMode: provider.mode,
    llmModel: provider.mode === 'live_llm' ? provider.model : 'none (deterministic fallback)',
    server: serverHealth,
  };
  if (args.json) printJson(report);
  else {
    process.stdout.write(
      `GateLoom doctor\n  Node:    ${report.node}\n  Platform:${report.platform}\n  git:     ${report.git}\n  LLM:     ${report.llmMode} (${report.llmModel})\n  Server:  ${typeof serverHealth === 'string' ? serverHealth : 'reachable'}\n`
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

  try {
    switch (args.command) {
      case 'scan':
        return await doScan(args);
      case 'demos': {
        const demos = DEMO_PRESETS.map((d) => ({ id: d.id, name: d.name, tagline: d.tagline }));
        if (args.json) printJson(demos);
        else demos.forEach((d) => process.stdout.write(`${d.id}  ${d.name} — ${d.tagline}\n`));
        return 0;
      }
      case 'history':
        return await doHistory(args);
      case 'show':
        return await doShow(args);
      case 'export':
        return await doExport(args);
      case 'doctor':
        return await doDoctor(args);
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
