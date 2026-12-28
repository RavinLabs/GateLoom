import { useState } from 'react';
import { Blocks, CheckCircle2, GitBranch, KeyRound, Loader2, Radar, Trash2, User } from 'lucide-react';
import { discoverLlmModels, testLlmConnection } from '../api.ts';
import { PROVIDER_PRESETS, type DefaultWorkspace, type GateLoomSettings, type ThemeId } from '../settings.ts';
import { CustomSelect } from './CustomSelect.tsx';
import { ModelCombobox } from './ModelCombobox.tsx';
import { GitHubSettings } from './GitHubSettings.tsx';
import { McpPanel } from './McpPanel.tsx';
import { ModelsPreview } from './ModelsPreview.tsx';
import { ProviderPicker } from './ProviderPicker.tsx';
import './settings.css';
type SettingsSection = 'profile' | 'provider' | 'github' | 'integrations' | 'data';
interface SettingsPanelProps {
  initial: GateLoomSettings;
  initialApiKey: string;
  onSave: (settings: GateLoomSettings, apiKey: string) => void;
  onClearHistory: () => Promise<number>;
  onResetAll: () => void;
}
const SECTIONS: Array<{ id: SettingsSection; label: string; desc: string; icon: typeof User }> = [
  { id: 'profile', label: 'Profile & General', desc: 'Name and workspace defaults', icon: User },
  { id: 'provider', label: 'AI Provider & Models', desc: 'Key, discovery, model selection', icon: KeyRound },
  { id: 'github', label: 'GitHub Connection', desc: 'gh CLI login or token connect', icon: GitBranch },
  { id: 'integrations', label: 'Integrations', desc: 'MCP server, CLI and GitHub tools', icon: Blocks },
  { id: 'data', label: 'Data & Reset', desc: 'Delete history and local data', icon: Trash2 },
];
export function SettingsPanel({ initial, initialApiKey, onSave, onClearHistory, onResetAll }: SettingsPanelProps) {
  const [section, setSection] = useState<SettingsSection>('profile');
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
  async function discover() {
    setBusy('discover');
    setError(null);
    setNotice(null);
    try {
      const list = await discoverLlmModels(form.baseUrl, apiKey);
      setModels(list);
      setNotice(`Discovered ${list.length} model(s) — click one in the models preview to select it.`);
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
    setForm({ theme: 'midnight', profileName: '', defaultWorkspace: 'github', providerPreset: 'openai', baseUrl: 'https://api.openai.com/v1', model: '', fastModel: '', strongModel: '' });
    setApiKey('');
    setModels([]);
    setNotice('All local settings cleared. Reloaded defaults.');
  }
  return (
    <div className="settings-layout">
      <nav className="settings-nav" aria-label="Settings sections">
        {SECTIONS.map(({ id, label, desc, icon: Icon }) => (
          <button
            key={id}
            className={`settings-nav-item ${section === id ? 'settings-nav-item-active' : ''}`}
            onClick={() => setSection(id)}
            aria-current={section === id}
          >
            <Icon size={16} />
            <span className="settings-nav-text">
              <span className="settings-nav-title">{label}</span>
              <span className="settings-nav-desc">{desc}</span>
            </span>
          </button>
        ))}
      </nav>
      <div className="settings-content" key={section}>
        {section === 'profile' && (
          <section className="card">
            <h2><User size={18} /> Profile &amp; General</h2>
            <div className="settings-grid">
              <label className="small-label">
                Display name
                <input type="text" placeholder="Your name (shown in sidebar)" value={form.profileName} onChange={(e) => set('profileName', e.target.value)} />
              </label>
              <div className="small-label">
                Default workspace when app opens
                <CustomSelect
                  ariaLabel="Default workspace"
                  value={form.defaultWorkspace}
                  onChange={(v) => set('defaultWorkspace', v as DefaultWorkspace)}
                  options={[
                    { value: 'github', label: 'GitHub URL' },
                    { value: 'mine', label: 'My GitHub' },
                    { value: 'local', label: 'Local Path' },
                    { value: 'paste', label: 'Paste Files' },
                  ]}
                />
              </div>
              <div className="small-label">
                Theme
                <CustomSelect
                  ariaLabel="Theme"
                  value={form.theme}
                  onChange={(v) => set('theme', v as ThemeId)}
                  options={[
                    { value: 'midnight', label: 'Midnight (default)' },
                    { value: 'graphite', label: 'Graphite' },
                    { value: 'forest', label: 'Forest' },
                    { value: 'slate', label: 'Slate' },
                  ]}
                />
              </div>
            </div>
            <p className="muted" style={{ marginTop: 10 }}>
              These preferences are saved in this browser and applied when the app loads.
            </p>
          </section>
        )}
        {section === 'provider' && (
          <section className="card">
            <h2><KeyRound size={18} /> AI Provider &amp; Models</h2>
            <div className="provider-layout">
              <div>
                <p className="muted">
                  The key is stored only in this browser session and sent per-scan to the GateLoom server,
                  which uses it for that scan only and never stores it. Leave it empty to use the server&apos;s
                  environment configuration, or run fully deterministic (no LLM).
                </p>
                <div className="settings-grid" style={{ marginTop: 10 }}>
                  <div className="small-label">
                    Provider preset
                    <ProviderPicker
                      selectedId={form.providerPreset}
                      onSelect={(preset) =>
                        setForm((f) => ({
                          ...f,
                          providerPreset: preset.id,
                          baseUrl: preset.baseUrl || f.baseUrl,
                        }))
                      }
                    />
                  </div>
                  <label className="small-label">
                    Base URL
                    <input type="url" placeholder="https://api.openai.com/v1" value={form.baseUrl} onChange={(e) => set('baseUrl', e.target.value)} />
                  </label>
                </div>
                {preset && <p className="muted">{preset.hint}</p>}
                <label className="small-label" style={{ display: 'block', marginTop: 8 }}>
                  API key
                  <input type="password" placeholder="(empty = use server env / deterministic fallback)" value={apiKey} onChange={(e) => setApiKey(e.target.value)} autoComplete="off" />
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
                    <ModelCombobox
                      value={form.model}
                      options={models}
                      ariaLabel="Model (advisor)"
                      placeholder="Click Discover or enter a real model ID"
                      onChange={(v) => set('model', v)}
                    />
                  </label>
                  <label className="small-label">
                    Fast model (optional)
                    <ModelCombobox
                      value={form.fastModel}
                      options={models}
                      ariaLabel="Fast model (optional)"
                      placeholder="Defaults to Model"
                      onChange={(v) => set('fastModel', v)}
                    />
                  </label>
                  <label className="small-label">
                    Strong model (optional)
                    <ModelCombobox
                      value={form.strongModel}
                      options={models}
                      ariaLabel="Strong model (optional)"
                      placeholder="Defaults to Model"
                      onChange={(v) => set('strongModel', v)}
                    />
                  </label>
                </div>
                <p className="muted">Discover fills the models preview on the right. Click a model to select it, or type any model id manually.</p>
              </div>
              <ModelsPreview
                models={models}
                model={form.model}
                fastModel={form.fastModel}
                strongModel={form.strongModel}
                onSelectModel={(id) => set('model', id)}
                onSelectFast={(id) => set('fastModel', id)}
                onSelectStrong={(id) => set('strongModel', id)}
              />
            </div>
          </section>
        )}
        {section === 'github' && <GitHubSettings />}
        {section === 'integrations' && <McpPanel />}
        {section === 'data' && (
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
        )}
        {notice && <div className="disclaimer-banner" style={{ background: 'rgba(74,222,128,0.08)', borderColor: 'rgba(74,222,128,0.3)', color: '#bbf7d0', marginTop: 14 }}>{notice}</div>}
        {error && <div className="error-box" style={{ marginTop: 14 }}>{error}</div>}
        <div className="settings-savebar">
          <button
            className="btn btn-primary"
            onClick={() => {
              onSave(form, apiKey);
              setNotice('Settings saved.');
            }}
          >
            Save settings
          </button>
          <span className="muted">Applies to new scans immediately after saving.</span>
        </div>
      </div>
    </div>
  );
}
