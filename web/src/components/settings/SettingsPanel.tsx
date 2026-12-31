import { useState } from 'react';
import { Blocks, CheckCircle2, Download, KeyRound, Loader2, Radar, ShieldCheck, Trash2, User } from 'lucide-react';
import { discoverLlmModels, testLlmConnection } from '../../api/api.ts';
import { loadCachedModels, PROVIDER_PRESETS, saveCachedModels, type GateLoomSettings } from '../../lib/settings.ts';
import { McpPanel } from './McpPanel.tsx';
import { ModelsPreview } from '../composer/ModelsPreview.tsx';
import { ProfileAccountCard } from '../auth/ProfileAccountCard.tsx';
import { ProviderPicker } from '../composer/ProviderPicker.tsx';
import { RulesEditorSection } from './RulesEditorSection';
import { SettingsUpdatesTab } from './SettingsUpdatesTab.tsx';
import './settings.css';
type SettingsSection = 'profile' | 'provider' | 'integrations' | 'updates' | 'data';
interface SettingsPanelProps {
  initial: GateLoomSettings;
  initialApiKey: string;
  onSave: (settings: GateLoomSettings, apiKey: string) => void;
  onClearHistory: () => Promise<number>;
  onResetAll: () => void;
}
const SECTIONS: Array<{ id: SettingsSection; label: string; desc: string; icon: typeof User }> = [
  { id: 'profile', label: 'Profile & General', desc: 'Account, GitHub & workspace defaults', icon: User },
  { id: 'provider', label: 'AI Provider & Models', desc: 'Key, discovery, model selection', icon: KeyRound },
  { id: 'integrations', label: 'Integrations', desc: 'MCP server, CLI and GitHub tools', icon: Blocks },
  { id: 'updates', label: 'Updates', desc: 'Check, download & install releases', icon: Download },
  { id: 'data', label: 'Data & Reset', desc: 'Delete history and local data', icon: Trash2 },
];
export function SettingsPanel({ initial, initialApiKey, onSave, onClearHistory, onResetAll }: SettingsPanelProps) {
  const [section, setSection] = useState<SettingsSection>('profile');
  const [form, setForm] = useState<GateLoomSettings>(initial);
  const [contextWindowDrafts, setContextWindowDrafts] = useState<Record<string, string>>({});
  const [apiKey, setApiKey] = useState(initialApiKey);
  const [models, setModels] = useState<string[]>(() => loadCachedModels(initial.baseUrl));
  const [busy, setBusy] = useState<'discover' | 'test' | null>(null);
  const [confirmClearHistory, setConfirmClearHistory] = useState(false);
  const [confirmResetKeys, setConfirmResetKeys] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const preset = PROVIDER_PRESETS.find((p) => p.id === form.providerPreset);
  function set<K extends keyof GateLoomSettings>(key: K, value: GateLoomSettings[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }
  function setModelContextWindow(modelId: string, rawValue: string) {
    setContextWindowDrafts((drafts) => ({ ...drafts, [modelId]: rawValue }));
    const value = rawValue === '' ? undefined : Number(rawValue);
    if (value !== undefined && (!Number.isInteger(value) || value < 8_000 || value > 10_000_000)) return;
    setForm((f) => {
      const next = { ...(f.contextWindows ?? {}) };
      if (value === undefined) delete next[modelId];
      else next[modelId] = value;
      return { ...f, contextWindows: next };
    });
  }
  const activeContextModelIds = [form.model, form.fastModel || form.model, form.strongModel || form.model].filter(Boolean);
  const invalidContextWindowDraft = activeContextModelIds.some((modelId) => {
    const raw = contextWindowDrafts[modelId];
    if (raw === undefined || raw === '') return false;
    const value = Number(raw);
    return !Number.isInteger(value) || value < 8_000 || value > 10_000_000;
  });
  async function discover() {
    setBusy('discover');
    setError(null);
    setNotice(null);
    try {
      const list = await discoverLlmModels(form.baseUrl, apiKey);
      setModels(list.map((model) => model.id));
      saveCachedModels(form.baseUrl, list);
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
    setContextWindowDrafts({});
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
          <>
          <section className="card">
            <h2><User size={18} /> Profile &amp; General</h2>
            <label className="small-label" style={{ display: 'block', maxWidth: 360 }}>
              Display name
              <input type="text" placeholder="Your name (shown in sidebar)" value={form.profileName} onChange={(e) => set('profileName', e.target.value)} />
            </label>
            <p className="muted" style={{ marginTop: 10 }}>
              Saved in this browser and displayed in your workspace sidebar.
            </p>
          </section>
          <ProfileAccountCard />
          </>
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
                <p className="muted" style={{ marginTop: 10 }}>Click <strong>Discover models</strong> to load live models in the preview panel on the right — select your default, fast, or strong model directly there.</p>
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
            <div className="settings-context-window-grid">
              {[
                ['Default model', form.model],
                ['Fast model', form.fastModel || form.model],
                ['Strong model', form.strongModel || form.model],
              ].map(([label, modelId]) => (
                <label className="small-label" key={`${label}:${modelId}`}>
                  {label} context window (tokens)
                  <input
                    type="number"
                    min={8000}
                    max={10000000}
                    step={1000}
                    value={contextWindowDrafts[modelId] ?? form.contextWindows?.[modelId] ?? ''}
                    placeholder="Use model default"
                    disabled={!modelId}
                    onChange={(event) => setModelContextWindow(modelId, event.target.value)}
                  />
                  <span className="muted settings-context-window-help">
                    Optional override for this exact model ID and provider deployment.
                  </span>
                </label>
              ))}
            </div>
            {invalidContextWindowDraft && (
              <p className="error" role="alert">Context windows must be whole numbers from 8,000 to 2,000,000 tokens.</p>
            )}
          </section>
        )}
        {section === 'integrations' && <McpPanel />}
        {section === 'updates' && <SettingsUpdatesTab />}
        {section === 'data' && (
          <section className="card">
            <h2><Trash2 size={18} /> Data &amp; Reset</h2>
            <div className="settings-safe-banner" role="note">
              <ShieldCheck size={16} />
              <span>
                <strong>App-only reset — your GitHub account is never touched.</strong>{' '}
                These actions only clear data stored inside GateLoom or this browser. They never modify,
                delete, or disconnect your GitHub account, repositories, pull requests, branches, or GitHub App installation.
              </span>
            </div>
            <div className="settings-reset-list">
              <div className="settings-reset-row">
                <div className="settings-reset-meta">
                  <span className="settings-reset-title">Delete GateLoom scan history</span>
                  <span className="settings-reset-desc">
                    Removes saved scan receipts and audit entries for your GateLoom account on this server only.
                  </span>
                </div>
                <div className="settings-reset-actions">
                  {confirmClearHistory ? (
                    <>
                      <button
                        className="btn btn-danger-outline"
                        type="button"
                        onClick={() => {
                          setConfirmClearHistory(false);
                          void clearHistory();
                        }}
                      >
                        Confirm delete
                      </button>
                      <button className="btn btn-ghost" type="button" onClick={() => setConfirmClearHistory(false)}>
                        Cancel
                      </button>
                    </>
                  ) : (
                    <button
                      className="btn btn-danger-outline"
                      type="button"
                      onClick={() => setConfirmClearHistory(true)}
                    >
                      Delete scan history
                    </button>
                  )}
                </div>
              </div>

              <div className="settings-reset-row">
                <div className="settings-reset-meta">
                  <span className="settings-reset-title">Clear browser settings &amp; session keys</span>
                  <span className="settings-reset-desc">
                    Resets local UI preferences and clears temporary provider/GitHub PAT keys stored in this browser tab.
                  </span>
                </div>
                <div className="settings-reset-actions">
                  {confirmResetKeys ? (
                    <>
                      <button
                        className="btn btn-danger-outline"
                        type="button"
                        onClick={() => {
                          setConfirmResetKeys(false);
                          resetAll();
                        }}
                      >
                        Confirm clear
                      </button>
                      <button className="btn btn-ghost" type="button" onClick={() => setConfirmResetKeys(false)}>
                        Cancel
                      </button>
                    </>
                  ) : (
                    <button
                      className="btn btn-ghost"
                      type="button"
                      onClick={() => setConfirmResetKeys(true)}
                    >
                      Clear settings &amp; keys
                    </button>
                  )}
                </div>
              </div>

              {window.gateloomDesktop?.isDesktop && (
                <div className="settings-reset-row">
                  <div className="settings-reset-meta">
                    <span className="settings-reset-title">Desktop app storage</span>
                    <span className="settings-reset-desc">
                      Inspect or clear cached files inside the local GateLoom Desktop directory.
                    </span>
                  </div>
                  <div className="settings-reset-actions">
                    <button
                      className="btn btn-ghost"
                      type="button"
                      onClick={() => {
                        void window.gateloomDesktop?.openDataDir().then((dir) => setNotice(`Opened data folder: ${dir}`));
                      }}
                    >
                      Open data folder
                    </button>
                    <button
                      className="btn btn-ghost"
                      type="button"
                      onClick={() => {
                        void window.gateloomDesktop?.clearCache().then(() => setNotice('Cleared desktop app cache.'));
                      }}
                    >
                      Clear app cache
                    </button>
                  </div>
                </div>
              )}
            </div>
          </section>
        )}
        <RulesEditorSection />
        {notice && <div className="disclaimer-banner" style={{ background: 'rgba(74,222,128,0.08)', borderColor: 'rgba(74,222,128,0.3)', color: '#bbf7d0', marginTop: 14 }}>{notice}</div>}
        {error && <div className="error-box" style={{ marginTop: 14 }}>{error}</div>}
        <div className="settings-savebar">
          <button
            className="btn btn-primary"
            disabled={invalidContextWindowDraft}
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
