import { useEffect, useRef, useState } from 'react';
import { ArrowUp, ChevronDown, FileText, Info, Paperclip, Plus, Square, X, Zap } from 'lucide-react';
import { ModelPicker } from './ModelPicker.tsx';
import './composerDock.css';
import './composerPicker.css';
import type { Effort } from '../settings.ts';
export interface Attachment {
  name: string;
  content: string;
  isImage: boolean;
}
interface ComposerDockProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  onStop?: () => void;
  busy: boolean;
  modelLabel: string;
  providerLabel: string;
  effort: Effort;
  models: string[];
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
  linkedRepo?: string | null;
}
const SLASH_COMMANDS = [
  { cmd: '/scan ', hint: 'Scan a repo URL or local path' },
  { cmd: '/explain ', hint: 'Explain a chain/rule, e.g. /explain CF-001' },
  { cmd: '/history', hint: 'List previous scans' },
  { cmd: '/doctor', hint: 'Runtime, provider and gh status' },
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
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              props.onSubmit();
            }
          }}
          placeholder="Ask GateLoom anything — “scan my workspace”, / for commands, @ for context…"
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
            {props.onWorkModeChange && (
              <div
                role="group"
                aria-label="Execution mode"
                title={
                  props.linkedRepo
                    ? `Linked GitHub repo: ${props.linkedRepo}`
                    : 'Switch between GitHub remote and Local workspace mode'
                }
                style={{
                  position: 'relative',
                  display: 'inline-grid',
                  gridTemplateColumns: '1fr 1fr',
                  alignItems: 'center',
                  height: 26,
                  padding: 2,
                  borderRadius: 999,
                  background: 'rgba(255,255,255,0.05)',
                  border: '1px solid rgba(148,163,184,0.16)',
                  fontSize: 11,
                  userSelect: 'none',
                }}
              >
                <span
                  aria-hidden="true"
                  style={{
                    position: 'absolute',
                    top: 2,
                    left: 2,
                    width: 'calc(50% - 2px)',
                    height: 'calc(100% - 4px)',
                    borderRadius: 999,
                    background: 'rgba(56,189,248,0.18)',
                    border: '1px solid rgba(56,189,248,0.42)',
                    transform: props.workMode === 'local' ? 'translateX(100%)' : 'translateX(0%)',
                    transition: 'transform 0.2s cubic-bezier(0.22, 1, 0.36, 1)',
                    pointerEvents: 'none',
                  }}
                />
                {(['github', 'local'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    aria-pressed={props.workMode === m}
                    onClick={() => props.onWorkModeChange?.(m)}
                    style={{
                      position: 'relative',
                      zIndex: 1,
                      padding: '0 9px',
                      height: '100%',
                      border: 'none',
                      background: 'transparent',
                      color: props.workMode === m ? '#e0f2fe' : '#94a3b8',
                      fontSize: 10.5,
                      fontWeight: props.workMode === m ? 600 : 400,
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                      transition: 'color 0.16s ease',
                    }}
                  >
                    {m === 'github' ? 'GitHub' : 'Local'}
                  </button>
                ))}
              </div>
            )}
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
              {toolsOpen && (
                <div
                  role="dialog"
                  aria-label="Callable agent tools"
                  style={{
                    position: 'absolute',
                    bottom: 'calc(100% + 8px)',
                    left: 0,
                    width: 320,
                    maxHeight: 300,
                    overflowY: 'auto',
                    padding: 10,
                    borderRadius: 12,
                    background: 'var(--panel, #111827)',
                    border: '1px solid var(--border-strong, rgba(148,163,184,0.22))',
                    boxShadow: '0 14px 36px rgba(0,0,0,0.48)',
                    zIndex: 40,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8, paddingBottom: 6, borderBottom: '1px solid var(--border, rgba(148,163,184,0.14))' }}>
                    <span style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--text, #e5e7eb)' }}>
                      Callable Agent Tools
                    </span>
                    <span style={{ fontSize: 10.5, color: 'var(--accent, #38bdf8)', fontFamily: 'var(--font-mono)' }}>
                      {toolsInfo ? `${toolsInfo.count} total` : 'loading…'}
                    </span>
                  </div>
                  {toolsError && <div style={{ fontSize: 11, color: '#f87171' }}>{toolsError}</div>}
                  {toolsInfo && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {toolsInfo.tools.map((t) => (
                        <div key={t.name} style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <code style={{ fontSize: 10.5, color: 'var(--text, #e5e7eb)', fontFamily: 'var(--font-mono)' }}>{t.name}</code>
                            <span style={{ fontSize: 9.5, padding: '1px 5px', borderRadius: 6, background: t.category === 'local' ? 'rgba(245,158,11,0.14)' : 'rgba(56,189,248,0.14)', color: t.category === 'local' ? '#fbbf24' : '#7dd3fc' }}>
                              {t.category}
                            </span>
                          </div>
                          <span style={{ fontSize: 10.5, color: 'var(--muted, #94a3b8)', lineHeight: 1.35 }}>{t.description}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
          {props.busy && props.onStop ? (
            <button
              className="dock-send-btn"
              onClick={props.onStop}
              aria-label="Stop"
              title="Stop agent run"
            >
              <Square size={14} fill="currentColor" />
            </button>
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
