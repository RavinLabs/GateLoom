import type { ProviderConfig } from '../config.js';
import { buildBlastRadiusGraph, buildCrossFileChains } from '../graph/index.js';
import { runPatchAndVerifyLoop } from '../patcher/index.js';
import { enrichChainExplanations, type AdvisorResult } from '../providers/index.js';
import { scanFile, type ScanFileResult } from '../scanner/index.js';
import type { CrossFileChain, Finding, ScanRun, ScannedFile, ScannedFileInput } from '../types.js';
import { ToolRegistry } from './registry.js';

export interface ScanFilesOutput {
  files: ScannedFile[];
  findings: Finding[];
}

export interface CorrelateOutput {
  chains: CrossFileChain[];
}

export interface AdviseOutput extends AdvisorResult {}

/** Registers every pipeline stage as a tool behind one execute contract. */
export function buildDefaultToolRegistry(providerConfig: ProviderConfig): ToolRegistry {
  const registry = new ToolRegistry();

  registry.register<ScannedFileInput[], ScanFilesOutput>({
    name: 'scan-files',
    description: 'Deterministic per-file security scan (workflow / Dockerfile / compose).',
    execute(inputs) {
      const files: ScannedFile[] = [];
      const findings: Finding[] = [];
      for (const input of inputs) {
        const res: ScanFileResult = scanFile(input.path, input.content, input.kind);
        files.push(res.file);
        findings.push(...res.findings);
      }
      return { files, findings };
    },
  });

  registry.register<{ files: ScannedFile[]; findings: Finding[] }, CorrelateOutput>({
    name: 'correlate',
    description: 'Cross-file risk chain correlation + blast-radius graph inputs.',
    execute({ files, findings }) {
      return { chains: buildCrossFileChains(files, findings) };
    },
  });

  registry.register<{ files: ScannedFile[]; findings: Finding[] }, ReturnType<typeof runPatchAndVerifyLoop>>({
    name: 'patch-and-verify',
    description: 'Deterministic patchers + re-parse/re-scan verification loop (bounded retry, frozen findings context).',
    execute({ files, findings }) {
      return runPatchAndVerifyLoop(files, findings);
    },
  });

  registry.register<{ chains: CrossFileChain[] }, AdviseOutput>({
    name: 'advise',
    description: 'Advisory LLM enrichment of chain explanations (never overrides deterministic findings).',
    async execute({ chains }) {
      return enrichChainExplanations(chains, providerConfig);
    },
  });

  registry.register<{ files: ScannedFile[]; findings: Finding[]; chains: CrossFileChain[] }, ScanRun['graph']>({
    name: 'build-graph',
    description: 'Blast-radius graph nodes/edges for the dashboard.',
    execute({ files, findings, chains }) {
      return buildBlastRadiusGraph(files, findings, chains);
    },
  });

  return registry;
}
