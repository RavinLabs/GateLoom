import { LineCounter, isMap, isPair, isScalar, isSeq, type Node } from 'yaml';
import type { FileKind } from '../types.js';
import { classifyFileKind } from './categories.js';
export function detectFileKind(filePath: string, hint?: FileKind): FileKind {
  if (hint) return hint;
  return classifyFileKind(filePath) ?? 'workflow';
}
export function getLine(lineCounter: LineCounter, node: Node | null | undefined, fallback = 1): number {
  if (!node || !node.range) return fallback;
  const pos = lineCounter.linePos(node.range[0]);
  return pos?.line ?? fallback;
}
export function snippetAtLine(lines: string[], line: number): string {
  const idx = Math.max(0, Math.min(lines.length - 1, line - 1));
  return (lines[idx] ?? '').trim().slice(0, 160);
}
export function findMapPair(mapNode: Node | null | undefined, key: string) {
  if (!isMap(mapNode)) return undefined;
  return mapNode.items.find((pair) => isPair(pair) && isScalar(pair.key) && String(pair.key.value) === key);
}
export function mkFindingId(ruleId: string, filePath: string, line: number, suffix = ''): string {
  return `${ruleId}:${filePath}:${line}${suffix ? `:${suffix}` : ''}`;
}
export { isMap, isScalar, isSeq };
