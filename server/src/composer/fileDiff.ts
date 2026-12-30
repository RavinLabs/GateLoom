import path from 'node:path';

export interface ComposerFileChange {
  filePath: string;
  additions: number;
  deletions: number;
  isNew: boolean;
  patch: string;
}

const MAX_PATCH_CHARS = 120_000;
const CONTEXT_LINES = 3;

function splitLines(text: string): string[] {
  if (!text) return [];
  const normalized = text.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  if (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();
  return lines;
}

interface DiffOp {
  kind: 'ctx' | 'add' | 'del';
  text: string;
  oldLine: number;
  newLine: number;
}

/**
 * Computes line-level diff operations using common prefix/suffix trimming
 * plus a bounded LCS matrix (falls back to clean replace block for huge files).
 */
function diffLines(before: string[], after: string[]): DiffOp[] {
  let prefix = 0;
  while (prefix < before.length && prefix < after.length && before[prefix] === after[prefix]) {
    prefix += 1;
  }
  let beforeEnd = before.length;
  let afterEnd = after.length;
  while (beforeEnd > prefix && afterEnd > prefix && before[beforeEnd - 1] === after[afterEnd - 1]) {
    beforeEnd -= 1;
    afterEnd -= 1;
  }

  const ops: DiffOp[] = [];
  for (let i = 0; i < prefix; i += 1) {
    ops.push({ kind: 'ctx', text: before[i], oldLine: i + 1, newLine: i + 1 });
  }

  const midBefore = before.slice(prefix, beforeEnd);
  const midAfter = after.slice(prefix, afterEnd);

  if (midBefore.length * midAfter.length <= 250_000) {
    const n = midBefore.length;
    const m = midAfter.length;
    const dp: Int32Array[] = Array.from({ length: n + 1 }, () => new Int32Array(m + 1));
    for (let i = n - 1; i >= 0; i -= 1) {
      for (let j = m - 1; j >= 0; j -= 1) {
        dp[i][j] = midBefore[i] === midAfter[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
    let i = 0;
    let j = 0;
    let oldL = prefix + 1;
    let newL = prefix + 1;
    while (i < n && j < m) {
      if (midBefore[i] === midAfter[j]) {
        ops.push({ kind: 'ctx', text: midBefore[i], oldLine: oldL++, newLine: newL++ });
        i += 1;
        j += 1;
      } else if (dp[i + 1][j] >= dp[i][j + 1]) {
        ops.push({ kind: 'del', text: midBefore[i], oldLine: oldL++, newLine: newL });
        i += 1;
      } else {
        ops.push({ kind: 'add', text: midAfter[j], oldLine: oldL, newLine: newL++ });
        j += 1;
      }
    }
    while (i < n) ops.push({ kind: 'del', text: midBefore[i++], oldLine: oldL++, newLine: newL });
    while (j < m) ops.push({ kind: 'add', text: midAfter[j++], oldLine: oldL, newLine: newL++ });
  } else {
    let oldL = prefix + 1;
    let newL = prefix + 1;
    for (const line of midBefore) ops.push({ kind: 'del', text: line, oldLine: oldL++, newLine: newL });
    for (const line of midAfter) ops.push({ kind: 'add', text: line, oldLine: oldL, newLine: newL++ });
  }

  for (let k = 0; k < before.length - beforeEnd; k += 1) {
    ops.push({
      kind: 'ctx',
      text: before[beforeEnd + k],
      oldLine: beforeEnd + k + 1,
      newLine: afterEnd + k + 1,
    });
  }
  return ops;
}

export function computeComposerFileChange(
  filePath: string,
  beforeText: string | null,
  afterText: string,
): ComposerFileChange {
  const isNew = beforeText === null;
  const before = splitLines(beforeText ?? '');
  const after = splitLines(afterText);
  const ops = diffLines(before, after);

  let additions = 0;
  let deletions = 0;
  const changedIndices: number[] = [];
  for (let i = 0; i < ops.length; i += 1) {
    if (ops[i].kind === 'add') {
      additions += 1;
      changedIndices.push(i);
    } else if (ops[i].kind === 'del') {
      deletions += 1;
      changedIndices.push(i);
    }
  }

  const label = path.basename(filePath) || filePath;
  if (changedIndices.length === 0) {
    return { filePath, additions: 0, deletions: 0, isNew, patch: '' };
  }

  const hunks: string[] = [`--- ${isNew ? '/dev/null' : `a/${label}`}`, `+++ b/${label}`];
  let idx = 0;
  while (idx < changedIndices.length) {
    const start = Math.max(0, changedIndices[idx] - CONTEXT_LINES);
    let end = Math.min(ops.length - 1, changedIndices[idx] + CONTEXT_LINES);
    while (idx + 1 < changedIndices.length && changedIndices[idx + 1] - CONTEXT_LINES <= end + 1) {
      idx += 1;
      end = Math.min(ops.length - 1, changedIndices[idx] + CONTEXT_LINES);
    }
    const slice = ops.slice(start, end + 1);
    const oldStart = slice[0]?.oldLine ?? 1;
    const newStart = slice[0]?.newLine ?? 1;
    const oldCount = slice.filter((o) => o.kind !== 'add').length;
    const newCount = slice.filter((o) => o.kind !== 'del').length;
    hunks.push(`@@ -${oldStart},${oldCount} +${newStart},${newCount} @@`);
    for (const o of slice) {
      hunks.push(`${o.kind === 'add' ? '+' : o.kind === 'del' ? '-' : ' '}${o.text}`);
    }
    idx += 1;
  }

  let patch = hunks.join('\n');
  if (patch.length > MAX_PATCH_CHARS) {
    patch = `${patch.slice(0, MAX_PATCH_CHARS)}\n... [diff truncated]`;
  }
  return { filePath, additions, deletions, isNew, patch };
}
