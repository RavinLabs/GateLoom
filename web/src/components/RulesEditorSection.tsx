import { useState } from 'react';
import { FileCode2, GitPullRequest, Play } from 'lucide-react';

interface RuleFinding {
  ruleId: string;
  severity: string;
  filePath: string;
  line: number;
  title: string;
}

interface RuleTestResponse {
  ok?: boolean;
  rulesLoaded: number;
  filesEvaluated: number;
  warnings: string[];
  findings: RuleFinding[];
  error?: string;
}

const DEFAULT_YAML = `version: 1
rules:
  - id: ORG-NO-CONSOLE-LOG
    severity: medium
    pattern: "console\\\\.log\\\\("
    files: "*.ts"
    exclude: "*.test.ts"
    message: "Use structured logger instead of console.log"
    remediation: "Import logger from your logging utility"
`;

const DEFAULT_SAMPLE_PATH = 'src/app.ts';
const DEFAULT_SAMPLE_CODE = `// Sample code to live-test your custom org rules
export function greet(name: string) {
  console.log("Hello", name);
  return name;
}
`;

export function RulesEditorSection() {
  const [rulesYaml, setRulesYaml] = useState(DEFAULT_YAML);
  const [samplePath, setSamplePath] = useState(DEFAULT_SAMPLE_PATH);
  const [sampleCode, setSampleCode] = useState(DEFAULT_SAMPLE_CODE);
  const [repoSlug, setRepoSlug] = useState('');
  const [testing, setTesting] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [result, setResult] = useState<RuleTestResponse | null>(null);
  const [prMessage, setPrMessage] = useState<string | null>(null);

  async function handleTest() {
    setTesting(true);
    setResult(null);
    try {
      const res = await fetch('/api/rules/test', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rulesYaml,
          files: [{ path: samplePath || 'src/app.ts', content: sampleCode }],
        }),
      });
      const data = (await res.json()) as RuleTestResponse;
      setResult(data);
    } catch (err) {
      setResult({ rulesLoaded: 0, filesEvaluated: 0, warnings: [], findings: [], error: String(err) });
    } finally {
      setTesting(false);
    }
  }

  async function handleCommitPr() {
    const clean = repoSlug.trim();
    if (!clean.includes('/')) {
      setPrMessage('Enter a repository like owner/repo first.');
      return;
    }
    setCommitting(true);
    setPrMessage(null);
    try {
      const [owner, repo] = clean.split('/');
      const res = await fetch('/api/github-app/create-pr', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          owner,
          repo,
          title: 'chore(security): add .gateloom/rules.yml org policy rules',
          description: 'Adds custom GateLoom org policy rules created in the Web Rule Editor.',
          files: [{ path: '.gateloom/rules.yml', content: rulesYaml }],
        }),
      });
      const data = (await res.json()) as { ok?: boolean; url?: string; number?: number; error?: string };
      if (!res.ok || data.error) {
        setPrMessage(`PR failed: ${data.error ?? `HTTP ${res.status}`}`);
      } else {
        setPrMessage(`Opened PR #${data.number ?? ''}: ${data.url ?? 'created'}`);
      }
    } catch (err) {
      setPrMessage(`PR failed: ${String(err)}`);
    } finally {
      setCommitting(false);
    }
  }

  return (
    <section className="card" style={{ marginTop: 14 }}>
      <h3 style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <FileCode2 size={14} /> Custom Org Rules Editor (<code>.gateloom/rules.yml</code>)
      </h3>
      <p className="muted" style={{ fontSize: 12, marginTop: 4 }}>
        Write Semgrep-style YAML rules, live-test them against sample code, and commit directly to GitHub as a PR.
      </p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 10, marginTop: 10 }}>
        <div>
          <label className="muted" style={{ fontSize: 11, display: 'block', marginBottom: 4 }}>
            .gateloom/rules.yml
          </label>
          <textarea
            value={rulesYaml}
            onChange={(e) => setRulesYaml(e.target.value)}
            rows={10}
            style={{ width: '100%', fontFamily: 'var(--font-mono)', fontSize: 11.5, padding: 8, borderRadius: 8 }}
          />
        </div>
        <div>
          <div style={{ display: 'flex', gap: 6, marginBottom: 4 }}>
            <input
              value={samplePath}
              onChange={(e) => setSamplePath(e.target.value)}
              placeholder="src/app.ts"
              style={{ flex: 1, fontFamily: 'var(--font-mono)', fontSize: 11, padding: '4px 8px', borderRadius: 6 }}
            />
          </div>
          <textarea
            value={sampleCode}
            onChange={(e) => setSampleCode(e.target.value)}
            rows={9}
            style={{ width: '100%', fontFamily: 'var(--font-mono)', fontSize: 11.5, padding: 8, borderRadius: 8 }}
          />
        </div>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 10 }}>
        <button className="btn-primary" type="button" onClick={handleTest} disabled={testing}>
          <Play size={12} /> {testing ? 'Testing…' : 'Test Rules'}
        </button>
        <input
          value={repoSlug}
          onChange={(e) => setRepoSlug(e.target.value)}
          placeholder="owner/repo (for PR commit)"
          style={{ minWidth: 200, fontFamily: 'var(--font-mono)', fontSize: 11.5, padding: '6px 9px', borderRadius: 6 }}
        />
        <button className="btn-ghost" type="button" onClick={handleCommitPr} disabled={committing}>
          <GitPullRequest size={12} /> {committing ? 'Opening PR…' : 'Commit PR'}
        </button>
      </div>

      {prMessage && (
        <p className="muted" style={{ fontSize: 11.5, marginTop: 8, fontFamily: 'var(--font-mono)' }}>
          {prMessage}
        </p>
      )}

      {result && (
        <div style={{ marginTop: 10, padding: 10, borderRadius: 8, background: 'var(--bg)', border: '1px solid var(--border)' }}>
          {result.error ? (
            <p className="red" style={{ margin: 0, fontSize: 12 }}>{result.error}</p>
          ) : (
            <>
              <p style={{ margin: 0, fontSize: 11.5, fontFamily: 'var(--font-mono)' }}>
                Loaded <strong>{result.rulesLoaded}</strong> rule(s) · Evaluated <strong>{result.filesEvaluated}</strong> file(s) · Found <strong>{result.findings.length}</strong> match(es)
              </p>
              {result.warnings.map((w) => (
                <p key={w} className="amber" style={{ margin: '4px 0 0', fontSize: 11.5 }}>[WARN] {w}</p>
              ))}
              {result.findings.map((f, i) => (
                <p key={`${f.ruleId}-${f.line}-${i}`} style={{ margin: '4px 0 0', fontSize: 11.5, fontFamily: 'var(--font-mono)' }}>
                  [{f.severity.toUpperCase()}] {f.ruleId} {f.filePath}:{f.line} — {f.title}
                </p>
              ))}
            </>
          )}
        </div>
      )}
    </section>
  );
}
