import type { FileKind, Finding, ScannedFile } from '../types.js';
import { detectFileKind } from './shared.js';
import { scanCompose } from './compose.js';
import { scanDockerfile } from './dockerfile.js';
import { scanWorkflow } from './workflow.js';
import { scanUniversalFile } from './universal.js';
export { detectFileKind };
export interface ScanFileResult {
  file: ScannedFile;
  findings: Finding[];
}
export function scanFile(filePath: string, content: string, hint?: FileKind): ScanFileResult {
  const kind = detectFileKind(filePath, hint);
  if (kind === 'dockerfile') return scanDockerfile(filePath, content);
  if (kind === 'compose') return scanCompose(filePath, content);
  if (kind === 'workflow') return scanWorkflow(filePath, content);
  return scanUniversalFile(filePath, content, kind);
}
