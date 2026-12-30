import { useState } from 'react';
import { CheckCircle2, FileCode2, GitPullRequest, Play } from 'lucide-react';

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

interface RulePreset {
  id: string;
  label: string;
  yaml: string;
  path: string;
  code: string;
}

const RULE_PRESETS: RulePreset[] = [
  {
    id: 'console-log',
    label: 'No console.log',
    path: 'src/app.ts',
    yaml: `version: 1
rules:
  - id: ORG-NO-CONSOLE-LOG
    severity: medium
    pattern: "console\\\\.log\\\\("
    files: "*.ts"
    exclude: "*.test.ts"
    message: "Use structured logger instead of console.log"
    remediation: "Import logger from your logging utility"
`,
    code: `// Sample code to live-test your custom org rules
export function greet(name: string) {
  console.log("Hello", name);
  return name;
}
`,
  },
  {
    id: 'no-eval',
    label: 'No eval() / Function()',
    path: 'src/utils/calc.ts',
    yaml: `version: 1
rules:
  - id: ORG-NO-EVAL
    severity: critical
    pattern: "\\\\beval\\\\(|new Function\\\\("
    files: "*.ts"
    exclude: "*.test.ts"
    message: "Dynamic code execution is banned in production"
    remediation: "Replace eval/Function with a safe parser or lookup table"
`,
    code: `export function runExpression(expr: string) {
  return eval(expr);
}
`,
  },
  {
    id: 'no-http',
    label: 'Enforce HTTPS URLs',
    path: 'src/config/endpoints.ts',
    yaml: `version: 1
rules:
  - id: ORG-NO-INSECURE-HTTP
    severity: high
    pattern: "http://(?!localhost|127\\\\.0\\\\.0\\\\.1)"
    files: "*.ts"
    exclude: "*.test.ts"
    message: "External API endpoints must use HTTPS"
    remediation: "Upgrade endpoint URL from http:// to https://"
`,
    code: `export const LOCAL_URL = "http://localhost:8787";
export const PROD_API = "http://api.example.com/v1/users";
`,
  },
  {
    id: 'no-secrets',
    label: 'No hardcoded tokens',
    path: 'src/services/client.ts',
    yaml: `version: 1
rules:
  - id: ORG-NO-HARDCODED-SECRET
    severity: critical
    pattern: "(api[_-]?key|secret|token)\\\\s*[:=]\\\\s*['\\"][A-Za-z0-9_\\\\-]{16,}['\\"]"
    files: "*.ts"
    exclude: "*.test.ts"
    message: "Possible hardcoded API key or secret token"
    remediation: "Load secrets from environment variables or a vault"
`,
    code: `export const clientConfig = {
  baseUrl: "https://api.example.com",
  apiKey: "EXAMPLE_PLACEHOLDER_TOKEN_123456",
};
`,
  },
];

function sevClass(severity: string): string {
  const s = severity.toLowerCase();
  if (s === 'critical') return 'rules-sev-pill rules-sev-critical';
  if (s === 'high') return 'rules-sev-pill rules-sev-high';
  if (s === 'low') return 'rules-sev-pill rules-sev-low';
  return 'rules-sev-pill rules-sev-medium';
}

export function RulesEditorSection() {
  const [rulesYaml, setRulesYaml] = useState(RULE_PRESETS[0].yaml);
  const [samplePath, setSamplePath] = useState(RULE_PRESETS[0].path);
  const [sampleCode, setSampleCode] = useState(RULE_PRESETS[0].code);
  const [repoSlug, setRepoSlug] = useState('');
  const [testing, setTesting] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [result, setResult] = useState<RuleTestResponse | null>(null);
  const [prStatus, setPrStatus] = useState<{ ok: boolean; text: string } | null>(null);

  function loadPreset(preset: RulePreset) {
    setRulesYaml(preset.yaml);
    setSamplePath(preset.path);
    setSampleCode(preset.code);
    setResult(null);
    setPrStatus(null);
  }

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
          files: [{ path: samplePath.trim() || 'src/app.ts', content: sampleCode }],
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
      setPrStatus({ ok: false, text: 'Enter a repository like owner/repo first.' });
      return;
    }
    setCommitting(true);
    setPrStatus(null);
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
        setPrStatus({ ok: false, text: data.error ?? `HTTP ${res.status}` });
      } else {
        setPrStatus({ ok: true, text: `Opened PR #${data.number ?? ''}: ${data.url ?? 'created'}` });
      }
    } catch (err) {
      setPrStatus({ ok: false, text: String(err) });
    } finally {
      setCommitting(false);
    }
  }

  return (
    <section className="card">
      <div className="rules-head">
        <div>
          <h3 className="rules-title">
            <FileCode2 size={16} style={{ color: 'var(--accent)' }} />
            Custom Org Rules Editor <code>.gateloom/rules.yml</code>
          </h3>
          <p className="muted" style={{ fontSize: 12, marginTop: 4, marginBottom: 0 }}>
            Write Semgrep-style YAML policy rules, live-test them in memory, and optionally open a PR on a connected repo.
          </p>
        </div>
      </div>

      <div className="rules-presets" aria-label="Rule presets">
        <span className="rules-preset-label">Presets:</span>
        {RULE_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            className="rules-preset-chip"
            onClick={() => loadPreset(preset)}
          >
            {preset.label}
          </button>
        ))}
      </div>

      <div className="rules-editor-grid">
        <div className="rules-pane">
          <div className="rules-pane-bar">
            <span className="rules-pane-label">.gateloom/rules.yml</span>
          </div>
          <textarea
            className="rules-code-box"
            value={rulesYaml}
            onChange={(e) => setRulesYaml(e.target.value)}
            spellCheck={false}
            aria-label="Custom org rules YAML"
          />
        </div>

        <div className="rules-pane">
          <div className="rules-pane-bar">
            <span className="rules-pane-label">Sample file</span>
            <input
              className="rules-pane-path"
              value={samplePath}
              onChange={(e) => setSamplePath(e.target.value)}
              placeholder="src/app.ts"
              aria-label="Sample file path"
            />
          </div>
          <textarea
            className="rules-code-box"
            value={sampleCode}
            onChange={(e) => setSampleCode(e.target.value)}
            spellCheck={false}
            aria-label="Sample source code"
          />
        </div>
      </div>

      <div className="rules-toolbar">
        <button className="btn btn-primary" type="button" onClick={handleTest} disabled={testing}>
          <Play size={13} /> {testing ? 'Testing…' : 'Test Rules'}
        </button>

        <div className="rules-pr-group">
          <input
            className="rules-repo-input"
            value={repoSlug}
            onChange={(e) => setRepoSlug(e.target.value)}
            placeholder="owner/repo (optional PR)"
            aria-label="Repository slug for pull request"
          />
          <button className="btn btn-ghost" type="button" onClick={handleCommitPr} disabled={committing}>
            <GitPullRequest size={13} /> {committing ? 'Opening PR…' : 'Commit PR'}
          </button>
        </div>
      </div>

      {prStatus && (
        <div
          className={prStatus.ok ? 'settings-safe-banner' : 'error-box'}
          style={{ marginTop: 12, marginBottom: 0 }}
        >
          {prStatus.ok && <CheckCircle2 size={15} />}
          <span>{prStatus.text}</span>
        </div>
      )}

      {result && (
        <div className="rules-results-panel">
          {result.error ? (
            <p className="red" style={{ margin: 0, fontSize: 12 }}>{result.error}</p>
          ) : (
            <>
              <div className="rules-results-summary">
                <span>Loaded <strong>{result.rulesLoaded}</strong> rule(s)</span>
                <span>·</span>
                <span>Evaluated <strong>{result.filesEvaluated}</strong> file(s)</span>
                <span>·</span>
                <span>Found <strong>{result.findings.length}</strong> match(es)</span>
              </div>
              {result.warnings.map((w) => (
                <p key={w} className="amber" style={{ margin: '6px 0 0', fontSize: 11.5 }}>[WARN] {w}</p>
              ))}
              {result.findings.length > 0 && (
                <div className="rules-findings-list">
                  {result.findings.map((f, i) => (
                    <div key={`${f.ruleId}-${f.line}-${i}`} className="rules-finding-row">
                      <span className={sevClass(f.severity)}>{f.severity}</span>
                      <span className="rules-finding-id">{f.ruleId}</span>
                      <span className="rules-finding-loc">{f.filePath}:{f.line}</span>
                      <span className="rules-finding-title">— {f.title}</span>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
