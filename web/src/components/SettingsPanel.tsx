import { useState } from 'react';
import { CheckCircle2, KeyRound, Loader2, Radar, Trash2, User } from 'lucide-react';
import { discoverLlmModels, testLlmConnection } from '../api.ts';
import {
  PROVIDER_PRESETS,
  type DefaultWorkspace,
  type GateLoomSettings,
} from '../settings.ts';

interface SettingsPanelProps {
  initial: GateLoomSettings;
  initialApiKey: string;
  onSave: (settings: GateLoomSettings, apiKey: string) => void;
  onClearHistory: () => Promise<number>;
  onResetAll: () => void;
}

export function SettingsPanel({ initial, initialApiKey, onSave, onClearHistory, onResetAll }: SettingsPanelProps) {
  const [form, setForm] = useState<GateLoomSettings>(initial);
  const [apiKey, setApiKey] = useState(initialApiKey);
  const [models, setModels] = useState<string[]>([]);
  const [busy, setBusy] = useState<'discover' | 'test' | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const preset = PROVIDER_PRESETS.find((p) => p.id === form.providerPreset);

  function set<K extends keyof GateLoomSettings>(key: K, value: GateLoomSettings[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  function applyPreset(id: string) {
    const p = PROVIDER_PRESETS.find((x) => x.id === id);
    setForm((f) => ({ ...f, providerPreset: id, baseUrl: p?.baseUrl ?? f.baseUrl }));
  }

  async function discover() {
    setBusy('discover');
    setError(null);
    setNotice(null);
    try {
      const list = await discoverLlmModels(form.baseUrl, apiKey);
      setModels(list);
      setNotice(`Discovered ${list.length} model(s) from this provider. Pick one below or type any model id.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Model discovery failed');
    } finally {
      setBusy(null);
    }
  }

  async function testConnection() {
    setBusy('test');
    setError(null);
    setNotice(null);
    try {
      const res = await testLlmConnection(form.baseUrl, apiKey);
      setNotice(`Connection OK — provider responded with ${res.modelCount} model(s).`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Connection test failed');
    } finally {
      setBusy(null);
    }
  }

  async function clearHistory() {
    if (!window.confirm('Delete ALL stored scan history on this server? This cannot be undone.')) return;
    setError(null);
    try {
      const removed = await onClearHistory();
      setNotice(`Deleted ${removed} stored scan(s).`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to clear history');
    }
  }

  function resetAll() {
    if (!window.confirm('Reset all GateLoom settings and stored API keys in this browser?')) return;
    onResetAll();
    setForm({ profileName: '', defaultWorkspace: 'github', providerPreset: 'openai', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini', fastModel: '', strongModel: '' });
    setApiKey('');
    setModels([]);
    setNotice('All local settings cleared. Reloaded defaults.');
  }

  const modelOptions = Array.from(new Set([...models, form.model, form.fastModel, form.strongModel].filter(Boolean)));

  return (
    <>
      <section className="card">
        <h2><User size={18} /> Profile &amp; General</h2>
        <div className="settings-grid">
          <label className="small-label">
            Display name
            <input
              type="text"
              placeholder="Your name (shown in sidebar)"
              value={form.profileName}
              onChange={(e) => set('profileName', e.target.value)}
            />
          </label>
          <label className="small-label">
            Default workspace when app opens
            <select
              value={form.defaultWorkspace}
              onChange={(e) => set('defaultWorkspace', e.target.value as DefaultWorkspace)}
            >
              <option value="github">GitHub URL</option>
              <option value="mine">My GitHub</option>
              <option value="local">Local Path</option>
              <option value="paste">Paste Files</option>
            </select>
          </label>
        </div>
      </section>

      <section className="card">
        <h2><KeyRound size={18} /> AI Provider &amp; Models</h2>
        <p className="muted">
          The key is stored only in this browser session and sent per-scan to the GateLoom server,
          which uses it for that scan only and never stores it. Leave it empty to use the server&apos;s
          environment configuration, or run fully deterministic (no LLM).
        </p>
        <div className="settings-grid">
          <label className="small-label">
            Provider preset
            <select value={form.providerPreset} onChange={(e) => applyPreset(e.target.value)}>
              {PROVIDER_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>{p.label}</option>
              ))}
            </select>
          </label>
          <label className="small-label">
            Base URL
            <input
              type="url"
              placeholder="https://api.openai.com/v1"
              value={form.baseUrl}
              onChange={(e) => set('baseUrl', e.target.value)}
            />
          </label>
        </div>
        {preset && <p className="muted">{preset.hint}</p>}
        <label className="small-label" style={{ display: 'block', marginTop: 8 }}>
          API key
          <input
            type="password"
            placeholder="(empty = use server env / deterministic fallback)"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            autoComplete="off"
          />
        </label>
        <div className="downloads" style={{ marginTop: 10 }}>
          <button className="btn" onClick={() => void discover()} disabled={busy !== null || !form.baseUrl.trim()}>
            {busy === 'discover' ? <Loader2 size={14} /> : <Radar size={14} />} Discover models
          </button>
          <button className="btn" onClick={() => void testConnection()} disabled={busy !== null || !form.baseUrl.trim()}>
            {busy === 'test' ? <Loader2 size={14} /> : <CheckCircle2 size={14} />} Test connection
          </button>
        </div>

        <div className="settings-grid" style={{ marginTop: 12 }}>
          <label className="small-label">
            Model (advisor)
            <input list="gateloom-models" value={form.model} onChange={(e) => set('model', e.target.value)} placeholder="gpt-4o-mini" />
          </label>
          <label className="small-label">
            Fast model (optional)
            <input list="gateloom-models" value={form.fastModel} onChange={(e) => set('fastModel', e.target.value)} placeholder="Defaults to Model" />
          </label>
          <label className="small-label">
            Strong model (optional)
            <input list="gateloom-models" value={form.strongModel} onChange={(e) => set('strongModel', e.target.value)} placeholder="Defaults to Model" />
          </label>
        </div>
        <datalist id="gateloom-models">
          {modelOptions.map((m) => (
            <option key={m} value={m} />
          ))}
        </datalist>
        <p className="muted">Discover fills the model lists from the provider&apos;s /models endpoint. You can also type any model id manually.</p>
      </section>

      <section className="card">
        <h2><Trash2 size={18} /> Data &amp; Reset</h2>
        <div className="downloads">
          <button className="btn" onClick={() => void clearHistory()}>Delete all scan history</button>
          <button className="btn" onClick={resetAll}>Clear saved settings &amp; keys</button>
        </div>
        <p className="muted" style={{ marginTop: 8 }}>
          Scan history lives on the GateLoom server (this deployment). Provider/GitHub keys live only in this browser session.
        </p>
      </section>

      {notice && <div className="disclaimer-banner" style={{ background: 'rgba(74,222,128,0.08)', borderColor: 'rgba(74,222,128,0.3)', color: '#bbf7d0' }}>{notice}</div>}
      {error && <div className="error-box" style={{ marginBottom: 16 }}>{error}</div>}

      <div className="downloads">
        <button
          className="btn btn-primary"
          onClick={() => {
            onSave(form, apiKey);
            setNotice('Settings saved.');
          }}
        >
          Save settings
        </button>
      </div>
    </>
  );
}
