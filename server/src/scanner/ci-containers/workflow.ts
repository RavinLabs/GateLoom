import { LineCounter, isMap, isScalar, isSeq, parseDocument, type Node } from 'yaml';
import type { Finding, ScannedFile } from '../../types.js';
import { findMapPair, getLine, mkFindingId, snippetAtLine } from '../shared.js';
import type { ScanFileResult } from '../index.js';
export function scanWorkflow(filePath: string, content: string): ScanFileResult {
  const lines = content.split(/\r?\n/);
  const lineCounter = new LineCounter();
  const doc = parseDocument(content, { lineCounter });
  const findings: Finding[] = [];
  if (doc.errors.length > 0) {
    return {
      file: {
        path: filePath,
        kind: 'workflow',
        content,
        syntaxValid: false,
        syntaxError: doc.errors[0].message,
      },
      findings,
    };
  }
  const root = doc.contents;
  if (!isMap(root)) {
    return {
      file: {
        path: filePath,
        kind: 'workflow',
        content,
        syntaxValid: false,
        syntaxError: 'GitHub Actions workflow root must be a YAML mapping/object.',
      },
      findings,
    };
  }
  // GH-001 / GH-002: Permissions check
  const permsPair = findMapPair(root, 'permissions');
  if (!permsPair) {
    findings.push({
      id: mkFindingId('GH-001', filePath, 1),
      ruleId: 'GH-001',
      severity: 'high',
      filePath,
      line: 1,
      snippet: snippetAtLine(lines, 1),
      title: 'Missing top-level permissions block',
      description:
        'Without an explicit permissions block, GITHUB_TOKEN inherits repository default permissions which may include broad write access.',
      status: 'open',
      remediationHint: 'Add explicit least-privilege `permissions: { contents: read }` at workflow top level.',
    });
  } else if (isScalar(permsPair.value) && String(permsPair.value.value) === 'write-all') {
    const line = getLine(lineCounter, permsPair.key as Node);
    findings.push({
      id: mkFindingId('GH-002', filePath, line),
      ruleId: 'GH-002',
      severity: 'critical',
      filePath,
      line,
      snippet: snippetAtLine(lines, line),
      title: 'Overly broad permissions: write-all',
      description: 'Granting write-all allows any compromised step or action to push code, alter releases, or write packages.',
      status: 'open',
      remediationHint: 'Replace `permissions: write-all` with least-privilege read scopes (`contents: read`).',
    });
  }
  // GH-003: pull_request_target check
  const onPair = findMapPair(root, 'on');
  let hasPrTarget = false;
  let prTargetLine = 1;
  if (onPair) {
    if (isMap(onPair.value)) {
      const prt = findMapPair(onPair.value, 'pull_request_target');
      if (prt) {
        hasPrTarget = true;
        prTargetLine = getLine(lineCounter, prt.key as Node);
      }
    } else if (isSeq(onPair.value)) {
      for (const item of onPair.value.items) {
        if (isScalar(item) && String(item.value) === 'pull_request_target') {
          hasPrTarget = true;
          prTargetLine = getLine(lineCounter, item);
        }
      }
    } else if (isScalar(onPair.value) && String(onPair.value.value) === 'pull_request_target') {
      hasPrTarget = true;
      prTargetLine = getLine(lineCounter, onPair.value);
    }
  }
  const jobsPair = findMapPair(root, 'jobs');
  if (jobsPair && isMap(jobsPair.value)) {
    for (const jobPair of jobsPair.value.items) {
      if (!isMap(jobPair.value) || !isScalar(jobPair.key)) continue;
      const jobName = String(jobPair.key.value);
      const stepsPair = findMapPair(jobPair.value, 'steps');
      if (!stepsPair || !isSeq(stepsPair.value)) continue;
      for (const stepNode of stepsPair.value.items) {
        if (!isMap(stepNode)) continue;
        // GH-005: Unpinned third-party action
        const usesPair = findMapPair(stepNode, 'uses');
        if (usesPair && isScalar(usesPair.value)) {
          const usesVal = String(usesPair.value.value).trim();
          const atIdx = usesVal.lastIndexOf('@');
          if (atIdx > 0 && !usesVal.startsWith('./') && !usesVal.startsWith('docker://')) {
            const ref = usesVal.slice(atIdx + 1);
            const isSha = /^[a-f0-9]{40}$/i.test(ref);
            if (!isSha) {
              const line = getLine(lineCounter, usesPair.value);
              findings.push({
                id: mkFindingId('GH-005', filePath, line, usesVal),
                ruleId: 'GH-005',
                severity: 'medium',
                filePath,
                line,
                snippet: snippetAtLine(lines, line),
                title: `Unpinned GitHub Action (${usesVal})`,
                description:
                  'Referencing a mutable tag or branch instead of a full 40-char commit SHA exposes builds to supply-chain tag hijacking.',
                status: 'open',
                remediationHint:
                  'Pin this action to its verified 40-character commit SHA (requires GitHub API lookup; marked manual_review if unverified).',
                meta: { action: usesVal, job: jobName },
              });
            }
          }
        }
        // GH-003: pull_request_target + explicit head ref checkout
        if (hasPrTarget && usesPair && isScalar(usesPair.value) && String(usesPair.value.value).includes('actions/checkout')) {
          const withPair = findMapPair(stepNode, 'with');
          const refPair = findMapPair(withPair?.value as Node | undefined, 'ref');
          if (refPair && isScalar(refPair.value) && String(refPair.value.value).includes('github.event.pull_request.head')) {
            const line = getLine(lineCounter, refPair.value);
            findings.push({
              id: mkFindingId('GH-003', filePath, line),
              ruleId: 'GH-003',
              severity: 'critical',
              filePath,
              line,
              snippet: snippetAtLine(lines, line),
              title: 'pull_request_target checks out untrusted PR head ref',
              description:
                `Triggered by pull_request_target (line ${prTargetLine}), checking out PR head code gives fork code access to secrets and write tokens.`,
              status: 'open',
              remediationHint: 'Switch trigger to `pull_request` or remove explicit checkout of untrusted `pull_request.head`.',
              meta: { job: jobName },
            });
          }
        }
        // GH-004: Script injection in run: block
        const runPair = findMapPair(stepNode, 'run');
        if (runPair && isScalar(runPair.value)) {
          const runText = String(runPair.value.value);
          const injectionRe =
            /\$\{\{\s*github\.event\.(issue\.title|issue\.body|pull_request\.title|pull_request\.body|pull_request\.head\.ref|comment\.body|head_commit\.message)/;
          const match = runText.match(injectionRe);
          if (match) {
            const baseLine = getLine(lineCounter, runPair.value);
            const relIdx = lines.findIndex((l, i) => i >= baseLine - 1 && l.includes(match[0].slice(0, 18)));
            const line = relIdx >= 0 ? relIdx + 1 : baseLine;
            findings.push({
              id: mkFindingId('GH-004', filePath, line),
              ruleId: 'GH-004',
              severity: 'high',
              filePath,
              line,
              snippet: snippetAtLine(lines, line),
              title: 'Potential workflow script injection in run block',
              description: `Untrusted event expression \`${match[0]}...\` is interpolated directly into a shell command.`,
              status: 'open',
              remediationHint: 'Pass the expression via an intermediate `env:` variable and reference it double-quoted in shell.',
              meta: { job: jobName, expression: match[0] },
            });
          }
        }
        // GH-006: Secret passed via Docker build-args (cross-file bridge!)
        const withPair = findMapPair(stepNode, 'with');
        if (withPair && isMap(withPair.value)) {
          const buildArgsPair = findMapPair(withPair.value, 'build-args');
          if (buildArgsPair && isScalar(buildArgsPair.value)) {
            const rawArgs = String(buildArgsPair.value.value);
            const startLine = getLine(lineCounter, buildArgsPair.value);
            const argLines = rawArgs.split(/\r?\n/);
            argLines.forEach((argLine, offset) => {
              const m = argLine.trim().match(/^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*\$\{\{\s*secrets\.([A-Za-z0-9_]+)\s*\}\}/);
              if (m) {
                const exactLine =
                  lines.findIndex((l, i) => i >= Math.max(0, startLine - 2) && l.includes(`${m[1]}=`) && l.includes(`secrets.${m[2]}`)) + 1 ||
                  startLine + offset;
                findings.push({
                  id: mkFindingId('GH-006', filePath, exactLine, m[1]),
                  ruleId: 'GH-006',
                  severity: 'high',
                  filePath,
                  line: exactLine,
                  snippet: snippetAtLine(lines, exactLine),
                  title: `Secret passed to Docker build-arg (${m[1]})`,
                  description: `Secret \`secrets.${m[2]}\` is passed as Docker \`build-arg\` \`${m[1]}\`. Build args can leak into image history and metadata.`,
                  status: 'open',
                  remediationHint: 'Use Docker BuildKit `--mount=type=secret` / `secrets:` input instead of `build-args`.',
                  meta: { buildArg: m[1], secretName: m[2], job: jobName },
                });
              }
            });
          }
        }
        if (runPair && isScalar(runPair.value)) {
          const runText = String(runPair.value.value);
          const re = /--build-arg\s+([A-Za-z_][A-Za-z0-9_]*)=\$\{\{\s*secrets\.([A-Za-z0-9_]+)\s*\}\}/g;
          let m: RegExpExecArray | null;
          while ((m = re.exec(runText)) !== null) {
            const line = lines.findIndex((l) => l.includes(`--build-arg`) && l.includes(m![1])) + 1 || getLine(lineCounter, runPair.value);
            findings.push({
              id: mkFindingId('GH-006', filePath, line, m[1]),
              ruleId: 'GH-006',
              severity: 'high',
              filePath,
              line,
              snippet: snippetAtLine(lines, line),
              title: `Secret passed via CLI --build-arg (${m[1]})`,
              description: `Secret \`secrets.${m[2]}\` is passed via \`--build-arg ${m[1]}\`, which can expose it in shell logs and image history.`,
              status: 'open',
              remediationHint: 'Use BuildKit `--secret` mounts instead of `--build-arg`.',
              meta: { buildArg: m[1], secretName: m[2], job: jobName },
            });
          }
        }
      }
    }
  }
  return {
    file: { path: filePath, kind: 'workflow', content, syntaxValid: true },
    findings,
  };
}
