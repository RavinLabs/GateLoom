import { useEffect, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { fetchDemos, fetchHealth, runScan, type DemoSummary, type ScanRun } from './api.ts';
import { BlastRadiusGraph } from './components/BlastRadiusGraph.tsx';
import { ChainList } from './components/ChainList.tsx';
import { DiffPanel } from './components/DiffPanel.tsx';
import { FindingsList } from './components/FindingsList.tsx';
import { KpiGrid } from './components/KpiGrid.tsx';
import { ScanInput } from './components/ScanInput.tsx';
import { TopBar } from './components/TopBar.tsx';

export default function App() {
  const [health, setHealth] = useState<{ ok: boolean; llmMode: string } | null>(null);
  const [demos, setDemos] = useState<DemoSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [run, setRun] = useState<ScanRun | null>(null);

  useEffect(() => {
    fetchHealth().then(setHealth).catch(() => {});
    fetchDemos().then(setDemos).catch(() => {});
  }, []);

  async function execute(payload: Parameters<typeof runScan>[0]) {
    setLoading(true);
    setError(null);
    try {
      const result = await runScan(payload);
      setRun(result);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Scan failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="page">
      <TopBar llmMode={health?.llmMode} />

      <ScanInput
        demos={demos}
        loading={loading}
        error={error}
        onDemo={(demoId) => execute({ demoId })}
        onRepo={(repoUrl) => execute({ repoUrl })}
        onPaste={(files) => execute({ files })}
      />

      {!run && !loading && (
        <section className="empty-state">
          <p>Click a demo preset above or paste any public GitHub repository URL to inspect cross-file risk chains, deterministic checks, and verified patches.</p>
        </section>
      )}

      {run && (
        <>
          <KpiGrid run={run} />

          <div className="disclaimer-banner">
            <AlertTriangle size={16} />
            <span>{run.summary.disclaimer}</span>
          </div>

          <ChainList run={run} />

          <section className="card">
            <h2>Blast-Radius Graph</h2>
            <BlastRadiusGraph nodes={run.graph.nodes} edges={run.graph.edges} />
          </section>

          <div className="two-col">
            <FindingsList run={run} />
            <DiffPanel run={run} />
          </div>
        </>
      )}
    </div>
  );
}
