import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import {
  fetchDemos,
  fetchHealth,
  fetchScan,
  fetchScans,
  runScan,
  type DemoSummary,
  type ScanListItem,
  type ScanRun,
} from './api.ts';
import { AgentSwarmPanel } from './components/AgentSwarmPanel.tsx';
import { AuditPanel } from './components/AuditPanel.tsx';
import { BlastRadiusGraph } from './components/BlastRadiusGraph.tsx';
import { ChainList } from './components/ChainList.tsx';
import { DiffPanel } from './components/DiffPanel.tsx';
import { FindingsList } from './components/FindingsList.tsx';
import { HistoryPanel } from './components/HistoryPanel.tsx';
import { KpiGrid } from './components/KpiGrid.tsx';
import { McpPanel } from './components/McpPanel.tsx';
import { ScanInput } from './components/ScanInput.tsx';
import { Sidebar, type AppView } from './components/Sidebar.tsx';

export default function App() {
  const [health, setHealth] = useState<{ ok: boolean; llmMode: string } | null>(null);
  const [demos, setDemos] = useState<DemoSummary[]>([]);
  const [history, setHistory] = useState<ScanListItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [run, setRun] = useState<ScanRun | null>(null);
  const [view, setView] = useState<AppView>('overview');
  const [selectedFindingId, setSelectedFindingId] = useState<string | null>(null);

  const refreshHistory = useCallback(() => {
    fetchScans().then(setHistory).catch(() => {});
  }, []);

  useEffect(() => {
    fetchHealth().then(setHealth).catch(() => {});
    fetchDemos().then(setDemos).catch(() => {});
    refreshHistory();
  }, [refreshHistory]);

  async function execute(payload: Parameters<typeof runScan>[0]) {
    setLoading(true);
    setError(null);
    try {
      const result = await runScan(payload);
      setRun(result);
      setSelectedFindingId(null);
      setView('overview');
      refreshHistory();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Scan failed');
    } finally {
      setLoading(false);
    }
  }

  async function openHistoryRun(id: string) {
    setLoading(true);
    setError(null);
    try {
      const result = await fetchScan(id);
      setRun(result);
      setSelectedFindingId(null);
      setView('overview');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load scan');
    } finally {
      setLoading(false);
    }
  }

  function jumpToFinding(findingId: string) {
    setSelectedFindingId(findingId);
    setView('findings');
  }

  return (
    <div className="layout">
      <Sidebar view={view} onNavigate={setView} llmMode={health?.llmMode} hasRun={run !== null} />

      <main className="main">
        <ScanInput
          demos={demos}
          loading={loading}
          error={error}
          onDemo={(demoId) => execute({ demoId })}
          onRepo={(repoUrl, token) => execute({ repoUrl, githubToken: token })}
          onPaste={(files) => execute({ files })}
          onLocalPath={(localPath) => execute({ localPath })}
        />

        {view === 'integrations' && <McpPanel />}

        {view === 'history' && (
          <HistoryPanel scans={history} loading={loading} onSelect={openHistoryRun} onRefresh={refreshHistory} />
        )}

        {view !== 'history' && view !== 'integrations' && !run && !loading && (
          <section className="empty-state">
            <p>Click a demo preset above or paste any public GitHub repository URL to inspect cross-file risk chains, deterministic checks, and verified patches.</p>
          </section>
        )}

        {run && view === 'overview' && (
          <>
            <KpiGrid run={run} />
            <div className="disclaimer-banner">
              <AlertTriangle size={16} />
              <span>{run.summary.disclaimer}</span>
            </div>
            <ChainList run={run} />
            <AgentSwarmPanel agents={run.agents ?? []} />
          </>
        )}

        {run && view === 'findings' && (
          <FindingsList run={run} selectedId={selectedFindingId} onSelect={setSelectedFindingId} />
        )}

        {run && view === 'graph' && (
          <section className="card">
            <h2>Blast-Radius Graph</h2>
            <p className="muted">Click a finding node to open it in Findings.</p>
            <BlastRadiusGraph nodes={run.graph.nodes} edges={run.graph.edges} onFindingClick={jumpToFinding} />
          </section>
        )}

        {run && view === 'diff' && <DiffPanel run={run} />}
        {run && view === 'audit' && <AuditPanel run={run} />}
      </main>
    </div>
  );
}
