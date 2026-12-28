import { useEffect, useState } from 'react';
import {
  dispatchGitHubWorkflow,
  fetchGhRepos,
  fetchGhStatus,
  fetchGitHubPulls,
  fetchGitHubWorkflowRuns,
  fetchGitHubWorkflows,
  listGitHubRepos,
  rerunGitHubAction,
  startGhLogin,
  validateGitHubToken,
  type GhRepoSummary,
  type GitHubPullRequest,
  type GitHubRepoSummary,
  type GitHubUser,
  type GitHubWorkflow,
  type GitHubWorkflowRun,
} from './api.ts';
export type HubTab = 'prs' | 'runs' | 'workflows' | 'token';
export function useGitHubConnection() {
  const [ghStatus, setGhStatus] = useState('Checking GitHub CLI…');
  const [ghAuthed, setGhAuthed] = useState(false);
  const [ghLoginName, setGhLoginName] = useState<string | null>(null);
  const [ghRepos, setGhRepos] = useState<GhRepoSummary[]>([]);
  const [loginInfo, setLoginInfo] = useState<{ url?: string; code?: string; detail: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [opBusy, setOpBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [token, setToken] = useState(() => sessionStorage.getItem('gateloom-github-token') ?? '');
  const [tokenUser, setTokenUser] = useState<GitHubUser | null>(null);
  const [tokenRepos, setTokenRepos] = useState<GitHubRepoSummary[]>([]);
  const [selectedRepo, setSelectedRepo] = useState('');
  const [tab, setTab] = useState<HubTab>('prs');
  const [prs, setPrs] = useState<GitHubPullRequest[]>([]);
  const [runs, setRuns] = useState<GitHubWorkflowRun[]>([]);
  const [workflows, setWorkflows] = useState<GitHubWorkflow[]>([]);
  const [loadingHub, setLoadingHub] = useState(false);
  const allRepos = ghRepos.length > 0 ? ghRepos.map((r) => r.fullName) : tokenRepos.map((r) => r.fullName);
  async function refreshGh() {
    setError(null);
    try {
      const s = await fetchGhStatus();
      setGhStatus(s.detail);
      setGhAuthed(s.authenticated);
      setGhLoginName(s.login ?? null);
      if (s.authenticated) {
        const repos = await fetchGhRepos().catch(() => []);
        setGhRepos(repos);
        if (repos.length > 0) setSelectedRepo((prev) => prev || repos[0].fullName);
      }
    } catch {
      setGhStatus('gh CLI unavailable on this server');
      setGhAuthed(false);
    }
  }
  useEffect(() => {
    void refreshGh();
    const saved = sessionStorage.getItem('gateloom-github-token') ?? '';
    if (saved) {
      validateGitHubToken(saved)
        .then(async (u) => {
          setTokenUser(u);
          const list = await listGitHubRepos(saved).catch(() => []);
          setTokenRepos(list);
          if (list.length > 0) setSelectedRepo((prev) => prev || list[0].fullName);
        })
        .catch(() => {});
    }
  }, []);
  useEffect(() => {
    if (!selectedRepo || (!ghAuthed && !tokenUser)) return;
    void loadRepoData(selectedRepo);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedRepo, ghAuthed, tokenUser]);
  async function loadRepoData(repo: string) {
    setLoadingHub(true);
    setError(null);
    try {
      const [p, r, w] = await Promise.all([
        fetchGitHubPulls(repo, 'open'),
        fetchGitHubWorkflowRuns(repo),
        fetchGitHubWorkflows(repo),
      ]);
      setPrs(p);
      setRuns(r);
      setWorkflows(w);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load GitHub PRs/Actions');
    } finally {
      setLoadingHub(false);
    }
  }
  async function beginLogin() {
    setBusy(true);
    setError(null);
    try {
      setLoginInfo(await startGhLogin());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'gh login start failed');
    } finally {
      setBusy(false);
    }
  }
  async function connectToken() {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const user = await validateGitHubToken(token);
      setTokenUser(user);
      sessionStorage.setItem('gateloom-github-token', token.trim());
      const list = await listGitHubRepos(token).catch(() => []);
      setTokenRepos(list);
      if (list.length > 0) setSelectedRepo((prev) => prev || list[0].fullName);
      setNotice(`Connected token for @${user.login} (${list.length} repos).`);
    } catch (e) {
      setTokenUser(null);
      setError(e instanceof Error ? e.message : 'GitHub connect failed');
    } finally {
      setBusy(false);
    }
  }
  function disconnectToken() {
    setToken('');
    setTokenUser(null);
    setTokenRepos([]);
    sessionStorage.removeItem('gateloom-github-token');
    setNotice('GitHub token disconnected.');
  }
  async function handleRerun(runId: number) {
    if (!selectedRepo) return;
    setOpBusy(`rerun:${runId}`);
    setError(null);
    setNotice(null);
    try {
      await rerunGitHubAction(selectedRepo, runId);
      setNotice(`Re-run triggered for workflow run #${runId}.`);
      await loadRepoData(selectedRepo);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Re-run failed');
    } finally {
      setOpBusy(null);
    }
  }
  async function handleDispatch(wf: GitHubWorkflow) {
    if (!selectedRepo) return;
    setOpBusy(`wf:${wf.id}`);
    setError(null);
    setNotice(null);
    try {
      await dispatchGitHubWorkflow(selectedRepo, wf.id, 'main');
      setNotice(`Dispatched "${wf.name}" on branch main.`);
      await loadRepoData(selectedRepo);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Dispatch failed');
    } finally {
      setOpBusy(null);
    }
  }
  const connectedLabel = ghAuthed
    ? `gh · @${ghLoginName}`
    : tokenUser
      ? `token · @${tokenUser.login}`
      : 'Not connected';
  return {
    ghStatus, ghAuthed, ghLoginName, ghRepos, loginInfo, busy, opBusy, notice, error,
    token, setToken, tokenUser, tokenRepos,
    selectedRepo, setSelectedRepo, tab, setTab, prs, runs, workflows, loadingHub,
    allRepos, refreshGh, loadRepoData, beginLogin, connectToken, disconnectToken,
    handleRerun, handleDispatch, connectedLabel,
  };
}
