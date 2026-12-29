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
  const chainStatus = (ids: string[]): CrossFileChain['status'] => {
    const allFixed = ids.every((id) => findings.find((f) => f.id === id)?.status === 'fixed_verified');
    const anyFixed = ids.some((id) => findings.find((f) => f.id === id)?.status === 'fixed_verified');
    return allFixed ? 'mitigated_verified' : anyFixed ? 'partial' : 'active';
  };
  const firstByRules = (rules: string[]) => activeFindings.find((f) => rules.includes(f.ruleId));

  // CF-004: Public IaC exposure -> Kubernetes privileged/root workload (-> root Dockerfile)
  const iacPublic = firstByRules(['IAC-001', 'IAC-002']);
  const k8sPriv = firstByRules(['K8S-001', 'K8S-002', 'K8S-003']);
  if (iacPublic && k8sPriv) {
    const links: CrossFileChain['links'] = [
      { filePath: iacPublic.filePath, line: iacPublic.line, snippet: iacPublic.snippet, role: 'source', label: iacPublic.title },
      { filePath: k8sPriv.filePath, line: k8sPriv.line, snippet: k8sPriv.snippet, role: dfRoot[0] ? 'bridge' : 'sink', label: k8sPriv.title },
    ];
    const relatedIds = [iacPublic.id, k8sPriv.id];
    if (dfRoot[0]) {
      links.push({ filePath: dfRoot[0].filePath, line: dfRoot[0].line, snippet: dfRoot[0].snippet, role: 'sink', label: dfRoot[0].title });
      relatedIds.push(dfRoot[0].id);
    }
    chains.push({
      id: `CF-004:${iacPublic.filePath}:${k8sPriv.filePath}`,
      chainId: 'CF-004',
      severity: 'critical',
      title: 'Public IaC exposure reaches privileged/root Kubernetes workload',
      whyCrossFileMatters:
        'An open CIDR/public bucket in Terraform and a root/privileged pod manifest each look moderate alone; joined together, external traffic can reach an over-privileged workload.',
      explanation: `\`${iacPublic.filePath}:${iacPublic.line}\` (${iacPublic.ruleId}) exposes infrastructure while \`${k8sPriv.filePath}:${k8sPriv.line}\` (${k8sPriv.ruleId}) runs with elevated container privileges${dfRoot[0] ? ` built from \`${dfRoot[0].filePath}\` (${dfRoot[0].ruleId})` : ''}.`,
      relatedFindingIds: relatedIds,
      links,
      status: chainStatus(relatedIds),
    });
  }

  // CF-005: Permissive serverless/edge CORS or HTTP + hardcoded secret
  const srvEdge = firstByRules(['SRV-001', 'SRV-002']);
  const hardSecret = firstByRules(['SEC-001', 'SRV-003', 'IAC-004', 'CI-002']);
  if (srvEdge && hardSecret && srvEdge.filePath !== hardSecret.filePath) {
    const relatedIds = [srvEdge.id, hardSecret.id];
    chains.push({
      id: `CF-005:${srvEdge.filePath}:${hardSecret.filePath}`,
      chainId: 'CF-005',
      severity: 'critical',
      title: 'Permissive edge/CORS config paired with hardcoded secret',
      whyCrossFileMatters:
        'Wildcard CORS or unencrypted HTTP on an edge config amplifies the blast radius of hardcoded credentials committed in another config file.',
      explanation: `\`${srvEdge.filePath}:${srvEdge.line}\` (${srvEdge.ruleId}) relaxes edge exposure while \`${hardSecret.filePath}:${hardSecret.line}\` (${hardSecret.ruleId}) contains a hardcoded credential pattern.`,
      relatedFindingIds: relatedIds,
      links: [
        { filePath: srvEdge.filePath, line: srvEdge.line, snippet: srvEdge.snippet, role: 'source', label: srvEdge.title },
        { filePath: hardSecret.filePath, line: hardSecret.line, snippet: hardSecret.snippet, role: 'sink', label: hardSecret.title },
      ],
      status: chainStatus(relatedIds),
    });
  }

  // CF-006: CI curl-to-shell + risky package lifecycle script / unpinned dep
  const ciShell = firstByRules(['CI-001']);
  const pkgRisk = firstByRules(['PKG-002', 'PKG-001']);
  if (ciShell && pkgRisk) {
    const relatedIds = [ciShell.id, pkgRisk.id];
    chains.push({
      id: `CF-006:${ciShell.filePath}:${pkgRisk.filePath}`,
      chainId: 'CF-006',
      severity: 'high',
      title: 'CI remote shell execution compounds package supply-chain risk',
      whyCrossFileMatters:
        'Unverified remote install scripts in CI combined with unpinned dependencies or install-time shell hooks multiply arbitrary code execution risk during builds.',
      explanation: `\`${ciShell.filePath}:${ciShell.line}\` (${ciShell.ruleId}) executes remote scripts without integrity checks alongside \`${pkgRisk.filePath}:${pkgRisk.line}\` (${pkgRisk.ruleId}).`,
      relatedFindingIds: relatedIds,
      links: [
        { filePath: ciShell.filePath, line: ciShell.line, snippet: ciShell.snippet, role: 'source', label: ciShell.title },
        { filePath: pkgRisk.filePath, line: pkgRisk.line, snippet: pkgRisk.snippet, role: 'sink', label: pkgRisk.title },
      ],
      status: chainStatus(relatedIds),
    });
  }

  // CF-007: Unpinned Kubernetes :latest image + unpinned/root Dockerfile
  const k8sLatest = firstByRules(['K8S-004']);
  const dfWeak = firstByRules(['DF-001', 'DF-002']);
  if (k8sLatest && dfWeak) {
    const relatedIds = [k8sLatest.id, dfWeak.id];
    chains.push({
      id: `CF-007:${k8sLatest.filePath}:${dfWeak.filePath}`,
      chainId: 'CF-007',
      severity: 'high',
      title: 'Unpinned Kubernetes :latest rollout built from weak Dockerfile',
      whyCrossFileMatters:
        'Deploying :latest prevents reproducible rollbacks while an unpinned or root Dockerfile increases impact if a mutable image tag is tampered with.',
      explanation: `\`${k8sLatest.filePath}:${k8sLatest.line}\` (${k8sLatest.ruleId}) references a mutable \`:latest\` tag paired with \`${dfWeak.filePath}:${dfWeak.line}\` (${dfWeak.ruleId}).`,
      relatedFindingIds: relatedIds,
      links: [
        { filePath: k8sLatest.filePath, line: k8sLatest.line, snippet: k8sLatest.snippet, role: 'source', label: k8sLatest.title },
        { filePath: dfWeak.filePath, line: dfWeak.line, snippet: dfWeak.snippet, role: 'sink', label: dfWeak.title },
      ],
      status: chainStatus(relatedIds),
    });
  }

  // CF-008: Disabled TLS verification + insecure HTTP endpoint
  const tlsOff = firstByRules(['SEC-002']);
  const httpEndpoint = firstByRules(['PKG-003', 'SRV-002']);
  if (tlsOff && httpEndpoint) {
    const relatedIds = [tlsOff.id, httpEndpoint.id];
    chains.push({
      id: `CF-008:${tlsOff.filePath}:${httpEndpoint.filePath}`,
      chainId: 'CF-008',
      severity: 'high',
      title: 'Disabled TLS verification combined with plain HTTP endpoint',
      whyCrossFileMatters:
        'Turning off certificate validation removes transport integrity across the deployment, exposing both internal proxies and upstream HTTP calls to MITM tampering.',
      explanation: `\`${tlsOff.filePath}:${tlsOff.line}\` (${tlsOff.ruleId}) disables TLS checks alongside \`${httpEndpoint.filePath}:${httpEndpoint.line}\` (${httpEndpoint.ruleId}).`,
      relatedFindingIds: relatedIds,
      links: [
        { filePath: tlsOff.filePath, line: tlsOff.line, snippet: tlsOff.snippet, role: 'source', label: tlsOff.title },
        { filePath: httpEndpoint.filePath, line: httpEndpoint.line, snippet: httpEndpoint.snippet, role: 'sink', label: httpEndpoint.title },
      ],
      status: chainStatus(relatedIds),
    });
  }
  return chains;
}
