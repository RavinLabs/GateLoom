import { useEffect, useRef, useState } from 'react';
import { ArrowUp, ChevronDown, FileText, Info, ListPlus, Paperclip, Plus, Search, Shield, ShieldCheck, Wrench, X, Zap } from 'lucide-react';
import type { ApprovalMode, DiscoveredModel } from '../../api/apiTypes.ts';
import { ModelPicker } from './ModelPicker.tsx';
import { SessionStatusGrid } from './SessionStatusGrid.tsx';
import './sessionStatusGrid.css';
import './composerDock.css';
import './composerPicker.css';
import './toolsPopover.css';
import type { Effort } from '../../lib/settings.ts';
export interface Attachment {
  name: string;
  content: string;
  isImage: boolean;
}
interface ComposerDockProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  onSteerSubmit?: () => void;
  onStop?: () => void;
  busy: boolean;
  modelLabel: string;
  providerLabel: string;
  effort: Effort;
  models: string[];
  modelMetadata?: Record<string, DiscoveredModel>;
  discovering: boolean;
  pickerOpen: boolean;
  onTogglePicker: () => void;
  onClosePicker: () => void;
  onSelectModel: (model: string) => void;
  onEffort: (effort: Effort) => void;
  onDiscover: () => void;
  attachments: Attachment[];
  onAttachments: (files: Attachment[]) => void;
  onRemoveAttachment: (name: string) => void;
  contextFiles: string[];
  onInsertText: (text: string) => void;
  workMode?: 'github' | 'local';
  onWorkModeChange?: (mode: 'github' | 'local') => void;
  approvalMode?: ApprovalMode;
  onApprovalModeChange?: (mode: ApprovalMode) => void;
  linkedRepo?: string | null;
}
const SLASH_COMMANDS = [
  { cmd: '/scan ', hint: 'Scan a repo URL or local path' },
  { cmd: '/explain ', hint: 'Explain a chain/rule, e.g. /explain CF-001' },
  { cmd: '/history', hint: 'List previous scans' },
  { cmd: '/doctor', hint: 'Runtime, provider and gh status' },
  { cmd: '/compact', hint: 'Compact conversation context into a structured checkpoint' },
  { cmd: '/export diff', hint: 'Download verified diff of last scan' },
  { cmd: '/help', hint: 'List what composer can do' },
];
async function filesToAttachments(list: FileList | null): Promise<Attachment[]> {
  if (!list) return [];
  const out: Attachment[] = [];
  for (const file of Array.from(list)) {
    const isImage = file.type.startsWith('image/');
    const content = isImage ? '' : await file.text().catch(() => '');
    out.push({ name: file.name, content, isImage });
  }
  return out;
}
export function ComposerDock(props: ComposerDockProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const plusWrapRef = useRef<HTMLDivElement>(null);
  const [plusOpen, setPlusOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [toolsInfo, setToolsInfo] = useState<{ count: number; tools: { name: string; description: string; category: string }[] } | null>(null);
  const [toolsError, setToolsError] = useState<string | null>(null);
  const [toolsQuery, setToolsQuery] = useState('');
  const [toolsTab, setToolsTab] = useState<'all' | 'gateloom' | 'local'>('all');
  const toolsRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!toolsOpen) return;
    function onDocClick(e: MouseEvent) {
      if (toolsRef.current && !toolsRef.current.contains(e.target as Node)) setToolsOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setToolsOpen(false);
    }
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [toolsOpen]);
  async function toggleToolsInfo() {
    const next = !toolsOpen;
    setToolsOpen(next);
    if (next && !toolsInfo) {
      setToolsError(null);
      try {
        const res = await fetch('/api/composer/tools');
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        setToolsInfo((await res.json()) as { count: number; tools: { name: string; description: string; category: string }[] });
      } catch (err) {
        setToolsError(err instanceof Error ? err.message : 'Failed to load tools');
      }
    }
  }
  const [hi, setHi] = useState(0);
  const [menuDismissed, setMenuDismissed] = useState(false);
  useEffect(() => {
    if (!plusOpen) return;
    function onDocClick(e: MouseEvent) {
      if (plusWrapRef.current && !plusWrapRef.current.contains(e.target as Node)) {
        setPlusOpen(false);
      }
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setPlusOpen(false);
    }
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [plusOpen]);
  const showSlash = props.value.startsWith('/');
  const atMatch = props.value.match(/@([\w./-]*)$/);
  const showAt = Boolean(atMatch && props.contextFiles.length > 0);
  const atQuery = (atMatch?.[1] ?? '').toLowerCase();
  const atFiles = props.contextFiles.filter((f) => f.toLowerCase().includes(atQuery)).slice(0, 8);
  useEffect(() => {
    setHi(0);
    setMenuDismissed(false);
  }, [props.value]);
  const slashOpen = showSlash && !menuDismissed;
  const atOpen = showAt && !menuDismissed && !slashOpen;
  const menuCount = slashOpen ? SLASH_COMMANDS.length : atOpen ? atFiles.length : 0;
  function insertSlash(cmd: string) {
    props.onInsertText(cmd === '/scan ' ? '/scan ' : cmd + ' ');
  }
  function insertAtFile(path: string) {
    props.onChange(props.value.replace(/@([\w./-]*)$/, `@${path} `));
  }
  return (
    <div className="composer-dock-wrap">
      {slashOpen && (
        <div className="dock-menu" role="menu" aria-label="Commands">
          {SLASH_COMMANDS.map((c, idx) => (
            <button key={c.cmd} className={`dock-menu-item ${idx === hi ? 'dock-menu-item-active' : ''}`} onMouseEnter={() => setHi(idx)} onClick={() => insertSlash(c.cmd)}>
              <Zap size={14} className="muted" />
              <span className="dock-menu-label">{c.cmd.trim()}</span>
              <span className="dock-menu-hint">{c.hint}</span>
            </button>
          ))}
        </div>
      )}
      {atOpen && (
        <div className="dock-menu" role="menu" aria-label="Context files">
          {atFiles.map((f, idx) => (
            <button key={f} className={`dock-menu-item ${idx === hi ? 'dock-menu-item-active' : ''}`} onMouseEnter={() => setHi(idx)} onClick={() => insertAtFile(f)}>
              <FileText size={14} className="muted" />
              <span className="dock-menu-label">{f}</span>
              <span className="dock-menu-hint">context</span>
            </button>
          ))}
        </div>
      )}
      <div className="composer-dock">
        {props.attachments.length > 0 && (
          <div className="dock-attachments">
            {props.attachments.map((a) => (
              <span key={a.name} className="dock-attachment-chip">
                <Paperclip size={12} /> {a.name}
                <button onClick={() => props.onRemoveAttachment(a.name)} aria-label={`Remove ${a.name}`}>
                  <X size={12} />
                </button>
              </span>
            ))}
          </div>
        )}
        <textarea
          value={props.value}
          onChange={(e) => props.onChange(e.target.value)}
          onKeyDown={(e) => {
            if (menuCount > 0) {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setHi((v) => (v + 1) % menuCount);
                return;
              }
              if (e.key === 'ArrowUp') {
                e.preventDefault();
                setHi((v) => (v - 1 + menuCount) % menuCount);
                return;
              }
              if (e.key === 'Escape') {
                e.preventDefault();
                setMenuDismissed(true);
                return;
              }
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                if (slashOpen) insertSlash(SLASH_COMMANDS[hi % SLASH_COMMANDS.length].cmd);
                else if (atFiles[hi]) insertAtFile(atFiles[hi]);
                return;
              }
            }
            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
              e.preventDefault();
              if (props.busy && props.onSteerSubmit) props.onSteerSubmit();
              else props.onSubmit();
              return;
            }
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              props.onSubmit();
            }
          }}
          placeholder={
            props.busy
              ? 'Enter queues next · Ctrl+Enter steers immediately while running…'
              : 'Ask GateLoom anything — “scan my workspace”, / for commands, @ for context…'
          }
          aria-label="Composer message"
          rows={2}
        />
        <div className="dock-bottom-row">
          <div className="dock-bottom-left">
            <div className="dock-plus-anchor" ref={plusWrapRef}>
              <button
                className="dock-icon-btn"
                onClick={() => setPlusOpen((v) => !v)}
                aria-label="Attach and insert options"
                title="Attach files, commands, context, shell-style commands"
              >
                <Plus size={16} />
              </button>
              {plusOpen && (
                <div className="dock-menu dock-menu-up" role="menu" aria-label="Insert options">
                  <button
                    className="dock-menu-item"
                    onClick={() => {
                      setPlusOpen(false);
                      fileRef.current?.click();
                    }}
                  >
                    <Paperclip size={14} className="muted" />
                    <span className="dock-menu-label">Images and files</span>
                    <span className="dock-menu-hint">config files are scanned</span>
                  </button>
                  <button
                    className="dock-menu-item"
                    onClick={() => {
                      setPlusOpen(false);
                      props.onInsertText('/');
                    }}
                  >
                    <Zap size={14} className="muted" />
                    <span className="dock-menu-label">Commands</span>
                    <span className="dock-menu-hint">/</span>
                  </button>
                  <button
                    className="dock-menu-item"
                    onClick={() => {
                      setPlusOpen(false);
                      props.onInsertText('@');
                    }}
                  >
                    <FileText size={14} className="muted" />
                    <span className="dock-menu-label">Context</span>
                    <span className="dock-menu-hint">@</span>
                  </button>
                  <button
                    className="dock-menu-item"
                    onClick={() => {
                      setPlusOpen(false);
                      props.onInsertText('!doctor');
                    }}
                  >
                    <span className="dock-menu-label">Shell-style command</span>
                    <span className="dock-menu-hint">!doctor · !scan &lt;target&gt;</span>
                  </button>
                </div>
              )}
            </div>
            <input
              ref={fileRef}
              type="file"
              multiple
              hidden
              accept=".yml,.yaml,.Dockerfile,text/*,image/*"
              onChange={(e) => {
                void filesToAttachments(e.target.files).then((atts) => {
                  if (atts.length) props.onAttachments(atts);
                });
                e.target.value = '';
              }}
            />
            <button
              className="dock-model-pill"
              onClick={props.onTogglePicker}
              aria-haspopup="dialog"
              aria-expanded={props.pickerOpen}
              title="Select model and effort"
            >
              <span className="dock-model-provider">GateLoom</span>
              <span className="dock-model-divider">/</span>
              <span className="dock-model-name">{props.modelLabel}</span>
              <span className="dock-model-effort">{props.effort}</span>
              <ChevronDown size={13} className="muted" />
            </button>
            <div ref={toolsRef} style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
              <button
                type="button"
                aria-label="Available agent tools"
                aria-expanded={toolsOpen}
                title={toolsInfo ? `${toolsInfo.count} callable agent tools` : 'View callable agent tools'}
                onClick={() => void toggleToolsInfo()}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 4,
                  height: 26,
                  padding: '0 7px',
                  borderRadius: 999,
                  border: '1px solid rgba(148,163,184,0.16)',
                  background: toolsOpen ? 'rgba(56,189,248,0.14)' : 'rgba(255,255,255,0.04)',
                  color: toolsOpen ? '#e0f2fe' : '#94a3b8',
                  fontSize: 10.5,
                  cursor: 'pointer',
                  transition: 'background 0.15s ease, color 0.15s ease',
                }}
              >
                <Info size={13} />
                {toolsInfo && <span>{toolsInfo.count}</span>}
              </button>
              {toolsOpen && (() => {
                const allTools = toolsInfo?.tools ?? [];
                const glCount = allTools.filter((t) => t.category !== 'local').length;
                const localCount = allTools.filter((t) => t.category === 'local').length;
                const q = toolsQuery.trim().toLowerCase();
                const filtered = allTools.filter((t) => {
                  if (toolsTab === 'gateloom' && t.category === 'local') return false;
                  if (toolsTab === 'local' && t.category !== 'local') return false;
                  return !q || t.name.toLowerCase().includes(q) || t.description.toLowerCase().includes(q);
                });
                return (
                  <div className="tools-popover" role="dialog" aria-label="Callable agent tools">
                    <div className="tools-pop-head">
                      <div className="tools-pop-title-row">
                        <span className="tools-pop-title">
                          <Wrench size={13} style={{ color: 'var(--accent, #38bdf8)' }} />
                          Callable Agent Tools
                        </span>
                        <span className="tools-pop-count">
                          {toolsInfo ? `${toolsInfo.count} total` : 'loading…'}
                        </span>
                      </div>
                      <label className="tools-pop-search">
                        <Search size={12} style={{ color: 'var(--faint, #64748b)', flexShrink: 0 }} />
                        <input
                          type="text"
                          value={toolsQuery}
                          onChange={(e) => setToolsQuery(e.target.value)}
                          placeholder="Filter tools by name or purpose…"
                          aria-label="Filter callable agent tools"
                        />
                        {toolsQuery && (
                          <button
                            type="button"
                            onClick={() => setToolsQuery('')}
                            aria-label="Clear filter"
                            style={{ border: 'none', background: 'transparent', color: 'var(--faint, #64748b)', cursor: 'pointer', display: 'inline-flex', padding: 0 }}
                          >
                            <X size={12} />
                          </button>
                        )}
                      </label>
                      <div className="tools-pop-tabs" role="tablist" aria-label="Tool category filter">
                        {([
                          ['all', 'All', allTools.length],
                          ['gateloom', 'GateLoom', glCount],
                          ['local', 'Local', localCount],
                        ] as const).map(([id, label, n]) => (
                          <button
                            key={id}
                            type="button"
                            role="tab"
                            aria-selected={toolsTab === id}
                            onClick={() => setToolsTab(id)}
                            className={`tools-pop-tab ${toolsTab === id ? 'tools-pop-tab-active' : ''}`}
                          >
                            <span>{label}</span>
                            <span className="tools-pop-tab-n">{n}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="tools-pop-list">
                      {toolsError && <div style={{ fontSize: 11, color: '#f87171', padding: 6 }}>{toolsError}</div>}
                      {!toolsError && toolsInfo && filtered.length === 0 && (
                        <div className="tools-pop-empty">No tools match “{toolsQuery}”.</div>
                      )}
                      {filtered.map((t) => (
                        <div key={t.name} className="tools-pop-card">
                          <div className="tools-pop-card-top">
                            <code className="tools-pop-name">{t.name}</code>
                            <span className={`tools-pop-badge ${t.category === 'local' ? 'tools-pop-badge-local' : 'tools-pop-badge-gl'}`}>
                              {t.category}
                            </span>
                          </div>
                          <span className="tools-pop-desc">{t.description}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}
            </div>
            {props.onApprovalModeChange && (() => {
              const mode: ApprovalMode = props.approvalMode ?? 'auto';
              const meta: Record<ApprovalMode, { label: string; short: string; color: string; bg: string; border: string; desc: string }> = {
                ask: {
                  label: 'Ask for approval',
                  short: 'Ask',
                  color: '#fbbf24',
                  bg: 'rgba(251,191,36,0.1)',
                  border: 'rgba(251,191,36,0.35)',
                  desc: 'Confirm every edit & command',
                },
                auto: {
                  label: 'Auto approve',
                  short: 'Auto',
                  color: '#7dd3fc',
                  bg: 'rgba(56,189,248,0.1)',
                  border: 'rgba(56,189,248,0.35)',
                  desc: 'Prompt only for serious tasks',
                },
                full: {
                  label: 'Full access',
                  short: 'Full',
                  color: '#fca5a5',
                  bg: 'rgba(248,113,113,0.12)',
                  border: 'rgba(248,113,113,0.38)',
                  desc: 'No prompts (guardrails stay on)',
                },
              };
              const cur = meta[mode];
              const nextOrder: ApprovalMode[] = ['ask', 'auto', 'full'];
              const nextMode = nextOrder[(nextOrder.indexOf(mode) + 1) % nextOrder.length];
              return (
                <button
                  type="button"
                  aria-label={`Approval mode: ${cur.label}`}
                  title={`${cur.label} — ${cur.desc}. Click to switch to ${meta[nextMode].label}.`}
                  onClick={() => props.onApprovalModeChange?.(nextMode)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    height: 24,
                    padding: '0 8px',
                    borderRadius: 7,
                    border: `1px solid ${cur.border}`,
                    background: cur.bg,
                    color: cur.color,
                    fontSize: 11,
                    fontWeight: 500,
                    cursor: 'pointer',
                    transition: 'background 0.15s ease, border-color 0.15s ease, color 0.15s ease',
                  }}
                >
                  {mode === 'ask' ? <Shield size={11} /> : mode === 'auto' ? <ShieldCheck size={11} /> : <Zap size={11} />}
                  <span>{cur.label}</span>
                </button>
              );
            })()}
          </div>
          {props.busy && props.onStop ? (
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              {(props.value.trim() || props.attachments.length > 0) && (
                <button
                  type="button"
                  className="dock-send-btn"
                  onClick={props.onSubmit}
                  aria-label="Queue message"
                  title="Queue message (Enter)"
                >
                  <ListPlus size={15} />
                </button>
              )}
              <button
                className="dock-send-btn dock-send-running"
                onClick={props.onStop}
                aria-label="Stop"
                title="Stop agent run"
              >
                <SessionStatusGrid status="running" size={15} title="Stop agent run" />
              </button>
            </div>
          ) : (
            <button
              className="dock-send-btn"
              onClick={props.onSubmit}
              disabled={props.busy || (!props.value.trim() && props.attachments.length === 0)}
              aria-label="Send"
              title="Send (Enter)"
            >
              <ArrowUp size={16} />
            </button>
          )}
        </div>
      </div>
      <ModelPicker
        providerLabel={props.providerLabel}
        open={props.pickerOpen}
        models={props.models}
        modelMetadata={props.modelMetadata}
        currentModel={props.modelLabel}
        effort={props.effort}
        discovering={props.discovering}
        onClose={props.onClosePicker}
        onSelect={props.onSelectModel}
        onEffort={props.onEffort}
        onDiscover={props.onDiscover}
      />
    </div>
  );
}
