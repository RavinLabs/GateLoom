/* Canonical 8-category universal configuration & security file classifier. */
import type { FileKind } from '../types.js';

export type ScanCategory =
  | 'ci_cd'
  | 'containers'
  | 'kubernetes'
  | 'iac'
  | 'serverless'
  | 'supply_chain'
  | 'secrets_headers'
  | 'governance';

export const CATEGORY_LABELS: Record<ScanCategory, string> = {
  ci_cd: 'CI/CD Pipelines',
  containers: 'Containers & Compose',
  kubernetes: 'Kubernetes & Helm',
  iac: 'Infrastructure as Code',
  serverless: 'Serverless & Edge',
  supply_chain: 'Package & Supply Chain',
  secrets_headers: 'Secrets & Headers',
  governance: 'Repo Governance',
};

export function categoryForKind(kind: FileKind): ScanCategory {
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
  }
}

export function classifyFileKind(filePath: string): FileKind | null {
  const lower = filePath.toLowerCase().replace(/\\/g, '/');
  const base = lower.split('/').pop() ?? lower;

  // 1. Containers & Compose
  if (base === 'dockerfile' || base.startsWith('dockerfile.') || base.endsWith('.dockerfile') || base === 'containerfile') {
    return 'dockerfile';
  }
  if (base.includes('compose') && (base.endsWith('.yml') || base.endsWith('.yaml'))) {
    return 'compose';
  }

  // 2. CI/CD Pipelines (GitHub Actions + multi-CI)
  if (lower.startsWith('.github/workflows/') && (lower.endsWith('.yml') || lower.endsWith('.yaml'))) {
    return 'workflow';
  }
  if (
    base === '.gitlab-ci.yml' ||
    base === 'azure-pipelines.yml' ||
    base === 'jenkinsfile' ||
    base === 'bitbucket-pipelines.yml' ||
    lower === '.circleci/config.yml'
  ) {
    return 'ci_config';
  }

  // 3. Kubernetes & Helm
  if (
    (lower.includes('/k8s/') || lower.startsWith('k8s/') ||
      lower.includes('/kubernetes/') || lower.startsWith('kubernetes/') ||
      lower.includes('/manifests/') || lower.startsWith('manifests/') ||
      lower.includes('/helm/') || lower.startsWith('helm/')) &&
    (lower.endsWith('.yml') || lower.endsWith('.yaml'))
  ) {
    return 'kubernetes';
  }
  if (base === 'chart.yaml' || base === 'kustomization.yaml' || base === 'kustomization.yml') {
    return 'kubernetes';
  }

  // 4. Infrastructure as Code (Terraform / Pulumi / CloudFormation / Bicep)
  if (
    base.endsWith('.tf') ||
    base.endsWith('.tfvars') ||
    base.endsWith('.bicep') ||
    base === 'pulumi.yaml' ||
    base === 'template.yml' ||
    base === 'template.yaml'
  ) {
    return 'iac';
  }

  // 5. Serverless & Edge
  if (
    base === 'serverless.yml' ||
    base === 'serverless.yaml' ||
    base === 'vercel.json' ||
    base === 'netlify.toml' ||
    base === 'wrangler.toml' ||
    base === 'fly.toml' ||
    base === 'render.yaml' ||
    base === 'app.yaml'
  ) {
    return 'serverless';
  }

  // 6. Package & Supply Chain
  if (
    base === 'package.json' ||
    base === 'pyproject.toml' ||
    base === 'requirements.txt' ||
    base === 'go.mod' ||
    base === 'cargo.toml' ||
    base === 'pom.xml' ||
    base === 'gemfile' ||
    base === 'composer.json'
  ) {
    return 'supply_chain';
  }

  // 7. Secrets & Config Hygiene
  if (
    base === '.env.example' ||
    base === 'nginx.conf' ||
    base === 'caddyfile' ||
    (base.startsWith('traefik') && (base.endsWith('.yml') || base.endsWith('.yaml')))
  ) {
    return 'secrets_headers';
  }

  // 8. Governance & Policy
  if (
    base === 'security.md' ||
    base === 'codeowners' ||
    lower === '.github/dependabot.yml' ||
    lower === '.github/dependabot.yaml' ||
    base === '.pre-commit-config.yaml' ||
    base === 'tsconfig.json'
  ) {
    return 'governance';
  }

  return null;
}

export function isScannableConfigPath(filePath: string): boolean {
  return classifyFileKind(filePath) !== null;
}
