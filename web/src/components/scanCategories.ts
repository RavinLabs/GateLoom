export type UiScanCategory =
  | 'ci_cd'
  | 'containers'
  | 'kubernetes'
  | 'iac'
  | 'serverless'
  | 'supply_chain'
  | 'secrets_headers'
  | 'governance';

export const CATEGORY_META: Record<UiScanCategory, { label: string; short: string; color: string }> = {
  ci_cd: { label: 'CI/CD Pipelines', short: 'CI/CD', color: '#38bdf8' },
  containers: { label: 'Containers & Compose', short: 'Docker', color: '#34d399' },
  kubernetes: { label: 'Kubernetes & Helm', short: 'K8s', color: '#a78bfa' },
  iac: { label: 'Infrastructure as Code', short: 'IaC', color: '#fbbf24' },
  serverless: { label: 'Serverless & Edge', short: 'Serverless', color: '#22d3ee' },
  supply_chain: { label: 'Package & Supply Chain', short: 'Packages', color: '#4ade80' },
  secrets_headers: { label: 'Secrets & Headers', short: 'Secrets', color: '#f87171' },
  governance: { label: 'Repo Governance', short: 'Governance', color: '#c084fc' },
};

export function categoryForFileKind(kind: string): UiScanCategory {
  switch (kind) {
    case 'workflow':
    case 'ci_config':
      return 'ci_cd';
    case 'dockerfile':
    case 'compose':
      return 'containers';
    case 'kubernetes':
      return 'kubernetes';
    case 'iac':
      return 'iac';
    case 'serverless':
      return 'serverless';
    case 'supply_chain':
      return 'supply_chain';
    case 'secrets_headers':
      return 'secrets_headers';
    case 'governance':
      return 'governance';
    default:
      return 'ci_cd';
  }
}

export function categoryForRuleId(ruleId: string): UiScanCategory {
  const prefix = ruleId.split('-')[0]?.toUpperCase() ?? '';
  if (prefix === 'GH' || prefix === 'CI') return 'ci_cd';
  if (prefix === 'DF' || prefix === 'DC') return 'containers';
  if (prefix === 'K8S') return 'kubernetes';
  if (prefix === 'IAC') return 'iac';
  if (prefix === 'SRV') return 'serverless';
  if (prefix === 'PKG') return 'supply_chain';
  if (prefix === 'SEC') return 'secrets_headers';
  if (prefix === 'GOV') return 'governance';
  return 'ci_cd';
}
