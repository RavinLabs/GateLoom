import type { CrossFileChain, Finding, ScannedFile } from '../types.js';

export function buildCrossFileChains(files: ScannedFile[], findings: Finding[]): CrossFileChain[] {
  const chains: CrossFileChain[] = [];
  const activeFindings = findings.filter((f) => f.status !== 'suppressed_context');

  const workflows = files.filter((f) => f.kind === 'workflow');
  const dockerfiles = files.filter((f) => f.kind === 'dockerfile');

  // CF-001: Secret passed via workflow build-arg -> consumed in Dockerfile ARG/ENV
  const ghBuildArgs = activeFindings.filter((f) => f.ruleId === 'GH-006' && f.meta?.buildArg);
  const dfSecrets = activeFindings.filter((f) => f.ruleId === 'DF-003' && f.meta?.argName);

  for (const wfFinding of ghBuildArgs) {
    const argName = wfFinding.meta!.buildArg;
    const secretName = wfFinding.meta!.secretName ?? argName;
    const matchingDf = dfSecrets.filter((df) => df.meta?.argName === argName);

    if (matchingDf.length > 0) {
      const dfEnv = matchingDf.find((df) => df.meta?.instruction === 'ENV');
      const dfArg = matchingDf.find((df) => df.meta?.instruction === 'ARG') ?? matchingDf[0];
      const relatedIds = [wfFinding.id, ...matchingDf.map((m) => m.id)];

      const links: CrossFileChain['links'] = [
        {
          filePath: wfFinding.filePath,
          line: wfFinding.line,
          snippet: wfFinding.snippet,
          role: 'source',
          label: `Workflow passes secrets.${secretName} into build-arg ${argName}`,
        },
        {
          filePath: dfArg.filePath,
          line: dfArg.line,
          snippet: dfArg.snippet,
          role: dfEnv ? 'bridge' : 'sink',
          label: `Dockerfile receives ARG ${argName} (build history exposure)`,
        },
      ];

      if (dfEnv && dfEnv.id !== dfArg.id) {
        links.push({
          filePath: dfEnv.filePath,
          line: dfEnv.line,
          snippet: dfEnv.snippet,
          role: 'sink',
          label: `Dockerfile promotes ${argName} into ENV (persisted in final image)`,
        });
      }

      const allFixed = relatedIds.every((id) => findings.find((f) => f.id === id)?.status === 'fixed_verified');
      const anyFixed = relatedIds.some((id) => findings.find((f) => f.id === id)?.status === 'fixed_verified');

      chains.push({
        id: `CF-001:${argName}`,
        chainId: 'CF-001',
        severity: 'critical',
        title: `Cross-file secret leak chain: secrets.${secretName} → build-arg ${argName} → Dockerfile image`,
        whyCrossFileMatters:
          'Separately, a workflow scanner only sees a build-arg and a Dockerfile linter only sees an ARG/ENV name. Joining both files proves a real GitHub Actions secret enters the built image layer metadata.',
        explanation: dfEnv
          ? `\`${wfFinding.filePath}:${wfFinding.line}\` passes \`secrets.${secretName}\` as \`${argName}\`, \`${dfArg.filePath}:${dfArg.line}\` accepts it via \`ARG\`, and \`${dfEnv.filePath}:${dfEnv.line}\` persists it into final image \`ENV\`.`
          : `\`${wfFinding.filePath}:${wfFinding.line}\` passes \`secrets.${secretName}\` as \`${argName}\` directly into \`${dfArg.filePath}:${dfArg.line}\` (\`ARG ${argName}\`), risking leakage in build layer history.`,
        relatedFindingIds: relatedIds,
        links,
        status: allFixed ? 'mitigated_verified' : anyFixed ? 'partial' : 'active',
      });
    }
  }

  // CF-002: Over-privileged workflow / pull_request_target -> builds & pushes root Dockerfile
  const wfPrivs = activeFindings.filter((f) => ['GH-001', 'GH-002', 'GH-003'].includes(f.ruleId));
  const dfRoot = activeFindings.filter((f) => f.ruleId === 'DF-001');
  if (workflows.length > 0 && dockerfiles.length > 0 && wfPrivs.length > 0 && dfRoot.length > 0) {
    const worstWf = wfPrivs.find((f) => f.ruleId === 'GH-003') ?? wfPrivs.find((f) => f.ruleId === 'GH-002') ?? wfPrivs[0];
    const rootDf = dfRoot[0];
    const relatedIds = [worstWf.id, rootDf.id];
    const allFixed = relatedIds.every((id) => findings.find((f) => f.id === id)?.status === 'fixed_verified');
    const anyFixed = relatedIds.some((id) => findings.find((f) => f.id === id)?.status === 'fixed_verified');

    chains.push({
      id: `CF-002:${worstWf.filePath}:${rootDf.filePath}`,
      chainId: 'CF-002',
      severity: worstWf.severity === 'critical' ? 'critical' : 'high',
      title: `Over-privileged CI pipeline builds root container image`,
      whyCrossFileMatters:
        'A workflow permission issue and a root Dockerfile look like separate hygiene notes. Linked together, a compromised CI run can modify/publish a container that executes as UID 0 in production.',
      explanation: `\`${worstWf.filePath}:${worstWf.line}\` (${worstWf.ruleId}) operates with excessive privileges while building \`${rootDf.filePath}\` which lacks a non-root \`USER\` instruction (${rootDf.ruleId}).`,
      relatedFindingIds: relatedIds,
      links: [
        {
          filePath: worstWf.filePath,
          line: worstWf.line,
          snippet: worstWf.snippet,
          role: 'source',
          label: worstWf.title,
        },
        {
          filePath: rootDf.filePath,
          line: rootDf.line,
          snippet: rootDf.snippet,
          role: 'sink',
          label: rootDf.title,
        },
      ],
      status: allFixed ? 'mitigated_verified' : anyFixed ? 'partial' : 'active',
    });
  }

  // CF-003: Workflow script injection -> builds Dockerfile
  const wfInjections = activeFindings.filter((f) => f.ruleId === 'GH-004');
  if (wfInjections.length > 0 && dockerfiles.length > 0) {
    const inj = wfInjections[0];
    const df = dockerfiles[0];
    const dfRisk = activeFindings.find((f) => f.filePath === df.path);
    const relatedIds = dfRisk ? [inj.id, dfRisk.id] : [inj.id];
    const allFixed = relatedIds.every((id) => findings.find((f) => f.id === id)?.status === 'fixed_verified');

    chains.push({
      id: `CF-003:${inj.filePath}:${inj.line}`,
      chainId: 'CF-003',
      severity: 'high',
      title: `Script injection in CI workflow can taint container build`,
      whyCrossFileMatters:
        'Untrusted event input interpolated into a shell step inside a workflow that builds a Dockerfile turns a text-injection bug into potential container build compromise.',
      explanation: `\`${inj.filePath}:${inj.line}\` interpolates untrusted event data directly in \`run:\` inside a pipeline referencing \`${df.path}\`.`,
      relatedFindingIds: relatedIds,
      links: [
        {
          filePath: inj.filePath,
          line: inj.line,
          snippet: inj.snippet,
          role: 'source',
          label: inj.title,
        },
        {
          filePath: df.path,
          line: 1,
          snippet: df.content.split(/\r?\n/)[0]?.trim() ?? '',
          role: 'sink',
          label: `Target container build (${df.path})`,
        },
      ],
      status: allFixed ? 'mitigated_verified' : 'active',
    });
  }

  return chains;
}
