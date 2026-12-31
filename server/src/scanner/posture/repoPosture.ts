import type { Finding } from '../../types.js';

export interface GitHubPostureSnapshot {
  branchProtected: boolean | null;
  requiredChecksEnabled: boolean | null;
  dependabotAlertsEnabled: boolean | null;
  secretScanningEnabled: boolean | null;
}

/**
 * Queries read-only GitHub repository security posture settings (branch protection,
 * required status checks, Dependabot alerts, secret scanning). Gracefully returns null
 * for any setting the installation token lacks permission to read.
 */
export async function fetchGitHubRepoPosture(
  owner: string,
  repo: string,
  defaultBranch: string,
  token?: string,
): Promise<GitHubPostureSnapshot> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'GateLoom-Posture/0.57',
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const snapshot: GitHubPostureSnapshot = {
    branchProtected: null,
    requiredChecksEnabled: null,
    dependabotAlertsEnabled: null,
    secretScanningEnabled: null,
  };

  try {
    const bpRes = await fetch(
      `https://api.github.com/repos/${owner}/${repo}/branches/${encodeURIComponent(defaultBranch)}/protection`,
      { headers, signal: AbortSignal.timeout(8_000) },
    );
    if (bpRes.ok) {
      const bp = (await bpRes.json()) as { required_status_checks?: unknown };
      snapshot.branchProtected = true;
      snapshot.requiredChecksEnabled = Boolean(bp.required_status_checks);
    } else if (bpRes.status === 404) {
      snapshot.branchProtected = false;
      snapshot.requiredChecksEnabled = false;
    }
  } catch {
    // leave null
  }

  try {
    const repoRes = await fetch(`https://api.github.com/repos/${owner}/${repo}`, {
      headers,
      signal: AbortSignal.timeout(8_000),
    });
    if (repoRes.ok) {
      const meta = (await repoRes.json()) as {
        security_and_analysis?: {
          secret_scanning?: { status?: string };
          dependabot_security_updates?: { status?: string };
        };
      };
      const sec = meta.security_and_analysis;
      if (sec?.secret_scanning?.status) {
        snapshot.secretScanningEnabled = sec.secret_scanning.status === 'enabled';
      }
      if (sec?.dependabot_security_updates?.status) {
        snapshot.dependabotAlertsEnabled = sec.dependabot_security_updates.status === 'enabled';
      }
    }
  } catch {
    // leave null
  }

  return snapshot;
}

export function postureSnapshotToFindings(posture: GitHubPostureSnapshot, branch: string): Finding[] {
  const out: Finding[] = [];
  if (posture.branchProtected === false) {
    out.push({
      id: 'gov-no-branch-protection',
      ruleId: 'GOV-BRANCH-UNPROTECTED',
      severity: 'medium',
      filePath: `branch:${branch}`,
      line: 1,
      snippet: `Default branch "${branch}" has no branch protection rules`,
      title: `Default branch "${branch}" is unprotected`,
      description: 'Direct pushes and force-pushes are allowed without required reviews or CI checks.',
      remediationHint: 'Enable branch protection rules on the default branch in GitHub Settings → Branches.',
      status: 'manual_review',
    });
  }
  if (posture.secretScanningEnabled === false) {
    out.push({
      id: 'gov-secret-scanning-off',
      ruleId: 'GOV-SECRET-SCAN-OFF',
      severity: 'low',
      filePath: 'github:security',
      line: 1,
      snippet: 'secret_scanning status: disabled',
      title: 'GitHub secret scanning is disabled',
      description: 'Pushed tokens or credentials will not be automatically flagged by GitHub.',
      remediationHint: 'Enable Secret Scanning and Push Protection in GitHub Settings → Code security.',
      status: 'manual_review',
    });
  }
  return out;
}
