import { useState } from 'react';
import { FileCode2, GitBranch, Play } from 'lucide-react';
import type { DemoSummary } from '../api.ts';

interface ScanInputProps {
  demos: DemoSummary[];
  loading: boolean;
  error: string | null;
  onDemo: (demoId: string) => void;
  onRepo: (repoUrl: string) => void;
  onPaste: (files: Array<{ path: string; content: string }>) => void;
}

export function ScanInput({ demos, loading, error, onDemo, onRepo, onPaste }: ScanInputProps) {
  const [repoUrl, setRepoUrl] = useState('');
  const [showPaste, setShowPaste] = useState(false);
  const [wfText, setWfText] = useState('');
  const [dfText, setDfText] = useState('');

  return (
    <section className="card input-card">
      <div className="demo-row">
        <span className="label">1-Click Demos:</span>
        {demos.map((d) => (
          <button
            key={d.id}
            className="btn btn-demo"
            disabled={loading}
            onClick={() => onDemo(d.id)}
            title={d.tagline}
          >
            <Play size={14} /> {d.name}
          </button>
        ))}
        <button className="btn btn-ghost" onClick={() => setShowPaste((v) => !v)}>
          <FileCode2 size={14} /> {showPaste ? 'Hide Paste' : 'Paste Files'}
        </button>
      </div>

      <form
        className="repo-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (repoUrl.trim()) onRepo(repoUrl.trim());
        }}
      >
        <GitBranch size={16} className="muted" />
        <input
          type="url"
          placeholder="https://github.com/owner/repo (public repo, static config fetch only — never executes code)"
          value={repoUrl}
          onChange={(e) => setRepoUrl(e.target.value)}
        />
        <button className="btn btn-primary" type="submit" disabled={loading || !repoUrl.trim()}>
          {loading ? 'Scanning…' : 'Scan Repo'}
        </button>
      </form>

      {showPaste && (
        <div className="paste-grid">
          <div>
            <label className="small-label">.github/workflows/ci.yml</label>
            <textarea
              rows={7}
              placeholder="Paste GitHub Actions workflow YAML..."
              value={wfText}
              onChange={(e) => setWfText(e.target.value)}
            />
          </div>
          <div>
            <label className="small-label">Dockerfile</label>
            <textarea
              rows={7}
              placeholder="Paste Dockerfile..."
              value={dfText}
              onChange={(e) => setDfText(e.target.value)}
            />
          </div>
          <div className="paste-actions">
            <button
              className="btn btn-primary"
              disabled={loading || (!wfText.trim() && !dfText.trim())}
              onClick={() => {
                const files: Array<{ path: string; content: string }> = [];
                if (wfText.trim()) files.push({ path: '.github/workflows/ci.yml', content: wfText });
                if (dfText.trim()) files.push({ path: 'Dockerfile', content: dfText });
                onPaste(files);
              }}
            >
              Analyze Pasted Files
            </button>
          </div>
        </div>
      )}

      {error && <div className="error-box">{error}</div>}
    </section>
  );
}
