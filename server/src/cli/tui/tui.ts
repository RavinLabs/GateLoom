import readline from 'node:readline';
import { PassThrough } from 'node:stream';
import { sendChatMessage } from './tuiActions.js';
import { runTuiSecuritySlashCommand } from './tuiSecurityCommands.js';
import { runComposerAgentLoop } from '../../composer/agentLoop.js';
import { resolvePermission } from '../../composer/permissions.js';
import type { RunStore } from '../../core/store.js';
import type { ScanRun } from '../../types.js';
import { discoverModels } from '../../llm/llmDiscovery.js';
import {
  loadCliSettings,
  providerConfigFromCliSettings,
  saveCliSettings,
  slotModel,
  CLI_EFFORTS,
  type CliSettings,
} from '../commands/settings.js';
import {
  deleteTuiSession,
  listTuiSessions,
  loadTuiSession,
  loadTuiSessionById,
  newTuiSession,
  saveTuiSession,
  sessionTitle,
  type TuiMessage,
  type TuiSessionSummary,
} from '../commands/sessionStore.js';
import { renderTui, type TuiMenuState, type TuiSessionsOverlay, type TuiSettingsOverlay } from './tuiRender.js';
import { applyMenuInsert, handleLineEditKey, stepPromptHistory } from './tuiLineKeys.js';
import {
  buildContextLines,
  buildSessionsOverlay,
  buildSettingsOverlay,
  buildTuiMenu,
  filterSessionsList,
  filterSettingsFields,
  SLASH_COMMANDS,
} from './tuiMenus.js';
import { hitTestPromptMeta, hitTestStatusBar, hitTestTabBar, parseSgrMouseEvents } from './tuiMouse.js';
import { CLI_PROVIDERS } from '../commands/providers.js';
import { handleSettingsKey as handleSettingsKeyExternal } from './tuiSettingsKeys.js';
export interface ChatTuiOptions {
  store: RunStore;
  initialRun?: ScanRun;
  homeDir?: string;
  /** Injectable streams for in-process tests (defaults to process stdio). */
  stdin?: NodeJS.ReadStream;
  stdout?: NodeJS.WriteStream;
}
/**
 * Full-screen chat TUI for GateLoom (same engine as the web Composer).
 * Works in any modern terminal: VS Code integrated terminal, Windows Terminal,
 * cmd/PowerShell (Windows), bash/zsh (Linux/macOS). Raw-mode key handling is
 * portable Node — no shell-specific scripts involved.
 */
export async function runChatTui(opts: ChatTuiOptions): Promise<void> {
  const inputStream = opts.stdin ?? process.stdin;
  const output = opts.stdout ?? process.stdout;
  if (!inputStream.isTTY || !output.isTTY) {
    throw new Error(
      'TUI requires an interactive terminal. Open VS Code integrated terminal, Windows Terminal, or bash and run `gateloom --tui` there.'
    );
  }
  const { store } = opts;
  let settings = loadCliSettings(opts.homeDir);

  interface TuiTabState {
    session: ReturnType<typeof loadTuiSession>;
    messages: TuiMessage[];
    lastRun?: ScanRun;
    input: string;
    cursor: number;
    scrollOffset: number;
  }

  const initialSession = loadTuiSession(opts.homeDir);
  const initialMessages: TuiMessage[] = [...initialSession.messages];
  if (opts.initialRun) {
    initialMessages.push({
      role: 'assistant',
      text: `Scan ${opts.initialRun.id} complete — ${opts.initialRun.summary.totalFindings} finding(s), ${opts.initialRun.summary.fixedVerified} fixed+verified, ${opts.initialRun.summary.manualReview} manual review.`,
      ts: Date.now(),
    });
  }
  const tabs: TuiTabState[] = [
    {
      session: initialSession,
      messages: initialMessages,
      lastRun: opts.initialRun,
      input: '',
      cursor: 0,
      scrollOffset: 0,
    },
  ];
  let activeTabIdx = 0;

  let session = tabs[0].session;
  let messages: TuiMessage[] = tabs[0].messages;
  let lastRun: ScanRun | undefined = tabs[0].lastRun;
  let input = '';
  let cursor = 0;
  let busy = false;
  let scrollOffset = 0;

  function syncTabOut() {
    tabs[activeTabIdx] = { session, messages, lastRun, input, cursor, scrollOffset };
  }
  function loadTabIn(idx: number) {
    activeTabIdx = idx;
    const t = tabs[idx];
    session = t.session;
    messages = t.messages;
    lastRun = t.lastRun;
    input = t.input;
    cursor = t.cursor;
    scrollOffset = t.scrollOffset;
    menuHi = 0;
  }
  function createNewTab() {
    syncTabOut();
    const s = newTuiSession();
    tabs.push({ session: s, messages: [], lastRun: undefined, input: '', cursor: 0, scrollOffset: 0 });
    loadTabIn(tabs.length - 1);
    saveTuiSession(session, opts.homeDir);
    draw();
  }
  function closeTabAt(idx: number) {
    if (idx < 0 || idx >= tabs.length) return;
    if (tabs.length === 1) {
      session = newTuiSession();
      messages = [];
      lastRun = undefined;
      input = '';
      cursor = 0;
      scrollOffset = 0;
      syncTabOut();
      saveTuiSession(session, opts.homeDir);
      draw();
      return;
    }
    syncTabOut();
    tabs.splice(idx, 1);
    const nextIdx = idx < activeTabIdx ? activeTabIdx - 1 : Math.max(0, Math.min(activeTabIdx, tabs.length - 1));
    loadTabIn(nextIdx);
    draw();
  }
  function closeActiveTab() {
    closeTabAt(activeTabIdx);
  }
  function openSessionById(id: string) {
    const existingIdx = tabs.findIndex((t) => t.session.id === id);
    if (existingIdx !== -1) {
      syncTabOut();
      loadTabIn(existingIdx);
      sessionsOpen = false;
      draw();
      return;
    }
    const loaded = loadTuiSessionById(id, opts.homeDir);
    if (!loaded) return;
    syncTabOut();
    tabs.push({ session: loaded, messages: [...loaded.messages], lastRun: undefined, input: '', cursor: 0, scrollOffset: 0 });
    loadTabIn(tabs.length - 1);
    sessionsOpen = false;
    draw();
  }
  function refreshSessionsList() {
    sessionsList = listTuiSessions(opts.homeDir);
  }
  let showContext = settings.showContext;
  let menuHi = 0;
  let menuDismissed = false;
  let modelPickerOpen = false;
  let modelItems: string[] = [];
  let modelBusy = false;
  let providerPickerOpen = false;
  let settingsOpen = false;
  let settingsSearch = '';
  let sessionsOpen = false;
  let sessionsSel = 0;
  let sessionsSearch = '';
  let sessionsList: TuiSessionSummary[] = [];
  let helpOpen = false;
  let cancelRequested = false;
  let pendingPerm: { id: string; tool: string } | null = null;
  let streamAbort: AbortController | null = null;
  let histIdx = -1;
  let histStash = '';
  let settingsSel = 0;
  let settingsEditing = false;
  let editBuffer = '';
  const color = Boolean(output.isTTY) && !process.env.NO_COLOR;
  const persist = () => {
    session = { ...session, title: sessionTitle(messages), messages };
    saveTuiSession(session, opts.homeDir);
  };
  function contextLines(): string[] {
    return buildContextLines({ sessionId: session.id, settings, lastRun, store });
  }
  function currentMenu(): TuiMenuState | null {
    return buildTuiMenu({
      input,
      contextFiles: lastRun?.files.map((f) => f.path) ?? [],
      modelPickerOpen,
      modelBusy,
      modelItems,
      providerPickerOpen,
      providerItems: CLI_PROVIDERS,
      currentBaseUrl: settings.baseUrl,
      currentModel: slotModel(settings),
      hi: menuHi,
    });
  }
  function settingsOverlay(): TuiSettingsOverlay | null {
    return buildSettingsOverlay({
      open: settingsOpen,
      settings,
      selected: settingsSel,
      editing: settingsEditing,
      editBuffer,
      search: settingsSearch,
    });
  }
  function sessionsOverlay(): TuiSessionsOverlay | null {
    return buildSessionsOverlay({
      open: sessionsOpen,
      sessions: sessionsList,
      currentSessionId: session.id,
      selected: sessionsSel,
      search: sessionsSearch,
    });
  }
  function draw() {
    const width = output.columns ?? 100;
    const height = output.rows ?? 30;
    const frame = renderTui({
      title: sessionTitle(messages),
      sessionId: session.id,
      model: slotModel(settings),
      effort: settings.effort,
      workspace: lastRun?.sourceRef ?? 'none',
      messages,
      input,
      cursor,
      busy,
      scrollOffset,
      showContext,
      showTimestamps: settings.showTimestamps,
      showTabBar: settings.showTabBar,
      showHomeHints: settings.showHomeHints,
      contextLines: contextLines(),
      menu: settingsOpen || sessionsOpen ? null : currentMenu(),
      settingsOverlay: settingsOverlay(),
      sessionsOverlay: sessionsOverlay(),
      helpOpen,
      tabs: tabs.map((t, i) => ({ title: sessionTitle(t.messages), active: i === activeTabIdx })),
      width,
      height,
      color,
    });
    output.write(`[H[2J${frame}`);
  }
  async function openModelPicker() {
    modelPickerOpen = true;
    menuHi = 0;
    draw();
    modelBusy = true;
    try {
      const discovered = await discoverModels(settings.baseUrl, settings.apiKey || undefined).catch(() => []);
      modelItems = [...new Set([settings.model, settings.fastModel, settings.strongModel, ...discovered.map((m) => m.id)].filter(Boolean))];
    } finally {
      modelBusy = false;
      draw();
    }
  }
  async function send(raw: string, onExit?: () => void) {
    const text = raw.trim();
    if (!text || busy) return;
    const lower = text.toLowerCase();

    // Local TUI-only GateLoom slash commands
    if (lower === '/models' || lower === '/model') {
      void openModelPicker();
      return;
    }
    if (lower === '/provider' || lower === '/providers') {
      providerPickerOpen = true;
      modelPickerOpen = false;
      menuHi = Math.max(0, CLI_PROVIDERS.findIndex((p) => p.baseUrl && p.baseUrl === settings.baseUrl));
      draw();
      return;
    }
    if (lower === '/settings' || lower === '/config') {
      settingsOpen = true;
      settingsSel = 0;
      settingsSearch = '';
      settingsEditing = false;
      draw();
      return;
    }
    if (lower === '/sessions' || lower === '/session') {
      syncTabOut();
      saveTuiSession(session, opts.homeDir);
      refreshSessionsList();
      sessionsOpen = true;
      sessionsSearch = '';
      sessionsSel = Math.max(0, sessionsList.findIndex((s) => s.id === session.id));
      draw();
      return;
    }
    if (lower === '/thinking' || lower === '/effort') {
      cycleEffort(1);
      messages = [...messages, { role: 'assistant', text: `Thinking effort set to: ${settings.effort} (model: ${slotModel(settings) || 'unset'})`, ts: Date.now() }];
      persist();
      draw();
      return;
    }
    if (lower.startsWith('/thinking ') || lower.startsWith('/effort ')) {
      const wanted = lower.split(/\s+/)[1] as CliSettings['effort'];
      if (!CLI_EFFORTS.includes(wanted)) {
        messages = [...messages, { role: 'assistant', text: `Valid thinking efforts: ${CLI_EFFORTS.join(' | ')}`, ts: Date.now() }];
      } else {
        settings = { ...settings, effort: wanted };
        saveCliSettings(settings, opts.homeDir);
        messages = [...messages, { role: 'assistant', text: `Thinking effort set to: ${wanted} (model: ${slotModel(settings) || 'unset'})`, ts: Date.now() }];
      }
      persist();
      draw();
      return;
    }
    if (lower === '/findings') {
      if (!lastRun) {
        messages = [...messages, { role: 'assistant', text: 'No active scan yet. Run `/scan <url|path>` first.', ts: Date.now() }];
      } else if (lastRun.findings.length === 0) {
        messages = [...messages, { role: 'assistant', text: `Scan ${lastRun.id}: 0 findings across ${lastRun.summary.totalFiles} file(s).`, ts: Date.now() }];
      } else {
        const lines = lastRun.findings.slice(0, 20).map((f) => `[${f.severity.toUpperCase()}] ${f.ruleId} ${f.filePath}:${f.line} (${f.status}) — ${f.title}`);
        messages = [...messages, { role: 'assistant', text: `Findings (${lastRun.findings.length}):\n${lines.join('\n')}`, ts: Date.now() }];
      }
      persist();
      draw();
      return;
    }
    if (lower === '/chains') {
      if (!lastRun) {
        messages = [...messages, { role: 'assistant', text: 'No active scan yet. Run `/scan <url|path>` first.', ts: Date.now() }];
      } else if (lastRun.chains.length === 0) {
        messages = [...messages, { role: 'assistant', text: `Scan ${lastRun.id}: 0 cross-file chains detected.`, ts: Date.now() }];
      } else {
        const lines = lastRun.chains.map((c) => `${c.chainId} [${c.severity.toUpperCase()}] (${c.status}) — ${c.title}`);
        messages = [...messages, { role: 'assistant', text: `Cross-file chains (${lastRun.chains.length}):\n${lines.join('\n')}`, ts: Date.now() }];
      }
      persist();
      draw();
      return;
    }
    if (lower === '/audit') {
      if (!lastRun) {
        messages = [...messages, { role: 'assistant', text: 'No active scan yet. Run `/scan <url|path>` first.', ts: Date.now() }];
      } else {
        const head = lastRun.auditTrail[lastRun.auditTrail.length - 1]?.hash ?? '—';
        messages = [
          ...messages,
          {
            role: 'assistant',
            text: `Audit trail: ${lastRun.auditChainValid ? 'VALID' : 'BROKEN'} · ${lastRun.auditTrail.length} events · head ${head.slice(0, 16)}…`,
            ts: Date.now(),
          },
        ];
      }
      persist();
      draw();
      return;
    }
    if (lower === '/update') {
      const idx = messages.length;
      messages = [...messages, { role: 'assistant', text: 'Checking for GateLoom updates…', ts: Date.now() }];
      persist();
      draw();
      void import('../commands/update.js')
        .then(({ runTerminalUpdate }) =>
          runTerminalUpdate((line) => {
            messages = messages.map((m, i) => (i === idx ? { ...m, text: `${m.text}\n${line}` } : m));
            draw();
          }),
        )
        .then((summary) => {
          messages = messages.map((m, i) => (i === idx ? { ...m, text: `${m.text}\n\n${summary}` } : m));
          persist();
          draw();
        })
        .catch((err) => {
          messages = messages.map((m, i) =>
            i === idx ? { ...m, text: `Update failed: ${err instanceof Error ? err.message : String(err)}` } : m,
          );
          persist();
          draw();
        });
      return;
    }
    if (lower === '/help' || lower === '/commands') {
      const list = SLASH_COMMANDS.map((c) => `  ${c.cmd.trim().padEnd(18)} ${c.hint}`).join('\n');
      messages = [
        ...messages,
        {
          role: 'assistant',
          text: `GateLoom Commands:\n${list}\n\nShortcuts: Ctrl+P models · Ctrl+, settings · Ctrl+O context · Tab effort · Ctrl+N new · Ctrl+C quit`,
          ts: Date.now(),
        },
      ];
      persist();
      draw();
      return;
    }
    if (lower === '/clear') {
      messages = [];
      scrollOffset = 0;
      persist();
      draw();
      return;
    }
    if (lower === '/new') {
      createNewTab();
      return;
    }
    if (lower === '/close') {
      closeActiveTab();
      return;
    }
    if (lower === '/exit' || lower === '/quit') {
      onExit?.();
      return;
    }
    if (/^\/(?:pr-gate|reachability|supply-chain|polyglot-sast|rules|ci-harden|login|logout)\b/.test(lower)) {
      messages = [...messages, { role: 'user', text, ts: Date.now() }];
      busy = true;
      draw();
      try {
        const out = await runTuiSecuritySlashCommand(text);
        if (out !== null) messages = [...messages, { role: 'assistant', text: out, ts: Date.now() }];
      } catch (err) {
        messages = [...messages, { role: 'assistant', text: `Error: ${err instanceof Error ? err.message : String(err)}`, ts: Date.now() }];
      } finally {
        busy = false;
        persist();
        draw();
      }
      return;
    }

    const history = messages.map((m) => ({ role: m.role, content: m.text }));
    messages = [...messages, { role: 'user', text, ts: Date.now() }];
    persist();
    busy = true;
    draw();
    try {
      const cfg = providerConfigFromCliSettings(settings);
      if (cfg.mode === 'live_llm') {
        const abort = new AbortController();
        streamAbort = abort;
        const streamIdx = messages.length;
        let streamedText = '';
        let activeTool = '';
        messages = [...messages, { role: 'assistant', text: '…', ts: Date.now() }];
        draw();
        const agent = await runComposerAgentLoop(text, {
          store,
          providerConfig: cfg,
          sessionId: session.id,
          localPathsAllowed: process.env.GATELOOM_ALLOW_LOCAL_PATHS === '1',
          history,
          requirePermissions: true,
          signal: abort.signal,
          onEvent: (ev) => {
            if (ev.type === 'text') {
              streamedText += ev.delta;
            } else if (ev.type === 'tool_start') {
              activeTool = `⚙ ${ev.name}…`;
            } else if (ev.type === 'tool_done') {
              activeTool = `✓ ${ev.call.name} (${ev.call.durationMs}ms)`;
            } else if (ev.type === 'subagent_start') {
              activeTool = `🤖 ${ev.role} (${ev.subagentId}) spawned…`;
            } else if (ev.type === 'subagent_tool_done') {
              activeTool = `↳ ${ev.role}: ${ev.call.ok ? '✓' : '✗'} ${ev.call.name} (${ev.call.durationMs}ms)`;
            } else if (ev.type === 'subagent_done') {
              activeTool = `${ev.ok ? '✓' : '✗'} ${ev.role} (${ev.summary})`;
            } else if (ev.type === 'permission_request') {
              pendingPerm = { id: ev.id, tool: ev.tool };
              activeTool = `[Permission: ${ev.tool}] press y allow · a always · n deny`;
            } else if (ev.type === 'scan') {
              lastRun = ev.scan;
            } else if (ev.type === 'compaction_started') {
              activeTool = `(compacting context… ${Math.round(ev.beforeTokens / 1000)}k tok)`;
            } else if (ev.type === 'compaction_ended') {
              activeTool = `(compacted ${ev.count} msg(s): ${Math.round(ev.beforeTokens / 1000)}k → ${Math.round(ev.afterTokens / 1000)}k tok · ${ev.mode})`;
            } else if (ev.type === 'compaction_failed') {
              activeTool = `(compaction failed: ${ev.error})`;
            } else if (ev.type === 'compacted') {
              activeTool = `(compacted ${ev.count} earlier turn(s))`;
            }
            const nextText = [activeTool, streamedText].filter(Boolean).join('\n') || '…';
            messages = messages.map((m, idx) => (idx === streamIdx ? { ...m, text: nextText } : m));
            draw();
          },
        });
        streamAbort = null;
        pendingPerm = null;
        if (agent) {
          const finalBody = cancelRequested ? 'Cancelled by user.' : agent.reply;
          cancelRequested = false;
          messages = messages.map((m, idx) => (idx === streamIdx ? { ...m, text: finalBody } : m));
          if (agent.scan) lastRun = agent.scan;
          return;
        }
        messages = messages.slice(0, streamIdx);
      }
      const res = await sendChatMessage(text, { store, settings, sessionId: session.id });
      if (cancelRequested) {
        cancelRequested = false;
        messages = [...messages, { role: 'assistant', text: 'Cancelled by user. (The scan may still complete in the background — check History.)', ts: Date.now() }];
      } else {
        messages = [...messages, { role: 'assistant', text: res.reply, ts: Date.now() }];
      }
      if (res.scan) lastRun = res.scan;
    } catch (err) {
      streamAbort = null;
      pendingPerm = null;
      messages = [
        ...messages,
        { role: 'assistant', text: `Error: ${err instanceof Error ? err.message : String(err)}`, ts: Date.now() },
      ];
    } finally {
      busy = false;
      persist();
      draw();
    }
  }
  function cycleEffort(dir: 1 | -1) {
    const idx = CLI_EFFORTS.indexOf(settings.effort);
    const next = CLI_EFFORTS[(idx + dir + CLI_EFFORTS.length) % CLI_EFFORTS.length];
    settings = { ...settings, effort: next };
    saveCliSettings(settings, opts.homeDir);
  }
  function handleSettingsKey(key: readline.Key): boolean {
    handleSettingsKeyExternal(
      {
        settings,
        setSettings: (s) => {
          const prevCtx = settings.showContext;
          settings = s;
          if (s.showContext !== prevCtx) showContext = s.showContext;
          saveCliSettings(s, opts.homeDir);
        },
        sel: settingsSel,
        setSel: (n) => {
          settingsSel = n;
        },
        editing: settingsEditing,
        setEditing: (v) => {
          settingsEditing = v;
        },
        editBuffer,
        setEditBuffer: (v) => {
          editBuffer = v;
        },
        search: settingsSearch,
        setSearch: (v) => {
          settingsSearch = v;
        },
        close: () => {
          settingsOpen = false;
          settingsSearch = '';
        },
        cycleEffort,
      },
      key
    );
    return true;
  }
  const restore = () => {
    if (inputStream.isTTY && typeof inputStream.setRawMode === 'function') inputStream.setRawMode(false);
    output.write('\x1b[?1006l\x1b[?1000l\x1b[?25h\x1b[?1049l');
  };
  output.write('\x1b[?1049h\x1b[?25l\x1b[?1000h\x1b[?1006h');
  if (typeof inputStream.setRawMode === 'function') inputStream.setRawMode(true);
  inputStream.resume();
  // Filter SGR mouse escape sequences out BEFORE readline parses keypresses,
  // so sequences like \x1b[<0;28;1M never leak as "0;28;1M" text into the prompt.
  const keyStream = new PassThrough();
  readline.emitKeypressEvents(keyStream);
  draw();
  await new Promise<void>((resolve) => {
    const onResize = () => draw();
    output.on('resize', onResize);

    // SGR mouse tracking: click tabs, "+", prompt card controls, status bar, and scroll wheel
    const onMouseData = (chunk: Buffer) => {
      const raw = chunk.toString('utf8');
      const stripped = raw.replace(/\x1b\[<\d+;\d+;\d+[Mm]/g, '');
      if (stripped.length > 0) keyStream.write(stripped);
      const events = parseSgrMouseEvents(raw);
      if (events.length === 0) return;
      const width = output.columns ?? 100;
      const height = output.rows ?? 30;
      const isHome = messages.length === 0 && !busy && !showContext;
      const mainW = showContext && width >= 78 ? Math.floor(width * 0.68) : width;
      const cardW = isHome ? Math.min(82, width - 6) : Math.min(78, Math.max(32, mainW - 4));
      const cardStart = Math.max(0, Math.floor(((isHome ? width : mainW) - cardW) / 2)) + 1;

      for (const ev of events) {
        if (!ev.press) continue;

        // Wheel up / down: scroll menu highlight if open, else scroll transcript
        if (ev.btn === 64 || ev.btn === 65) {
          const delta = ev.btn === 64 ? -1 : 1;
          if (settingsOpen) {
            const count = Math.max(1, filterSettingsFields(settingsSearch).length);
            settingsSel = (settingsSel + delta + count) % count;
          } else if (sessionsOpen) {
            const count = Math.max(1, filterSessionsList(sessionsList, sessionsSearch).length);
            sessionsSel = (sessionsSel + delta + count) % count;
          } else if (providerPickerOpen) {
            menuHi = (menuHi + delta + CLI_PROVIDERS.length) % CLI_PROVIDERS.length;
          } else if (modelPickerOpen && modelItems.length > 0) {
            menuHi = (menuHi + delta + modelItems.length) % modelItems.length;
          } else {
            const m = currentMenu();
            if (m && !menuDismissed && m.items.length > 0) {
              menuHi = (menuHi + delta + m.items.length) % m.items.length;
            } else {
              scrollOffset = ev.btn === 64 ? scrollOffset + 3 : Math.max(0, scrollOffset - 3);
            }
          }
          draw();
          continue;
        }

        if (ev.btn !== 0) continue;

        // Row 1: top tab bar ("1: title ×", "+", ...)
        if (settings.showTabBar && ev.row === 1) {
          const hit = hitTestTabBar({
            col: ev.col,
            tabTitles: tabs.map((t) => sessionTitle(t.messages)),
          });
          if (hit?.kind === 'tab_close') {
            closeTabAt(hit.index);
          } else if (hit?.kind === 'tab') {
            syncTabOut();
            loadTabIn(hit.index);
            draw();
          } else if (hit?.kind === 'new_tab') {
            createNewTab();
          }
          continue;
        }

        // Bottom status bar ("ctrl+, settings", "ctrl+o context", "ctrl+c quit")
        if (ev.row === height) {
          const action = hitTestStatusBar(ev.col, width);
          if (action === 'settings') {
            settingsOpen = !settingsOpen;
            settingsSel = 0;
            draw();
          } else if (action === 'context') {
            showContext = !showContext;
            draw();
          } else if (action === 'quit') {
            cleanup();
            resolve();
          }
          continue;
        }

        // Prompt card bottom metadata row ("tab effort" / "ctrl+p models")
        if (!isHome && ev.row === height - 1) {
          const hit = hitTestPromptMeta(ev.col, cardStart, cardW);
          if (hit === 'effort') {
            cycleEffort(1);
            draw();
          } else if (hit === 'models') {
            void openModelPicker();
          }
          continue;
        }
      }
    };
    inputStream.on('data', onMouseData);

    const onKey = (str: string, key: readline.Key) => {
      if (str && str.startsWith('\x1b[<')) return;
      if (key?.sequence && key.sequence.startsWith('\x1b[<')) return;
      void (async () => {
        if (pendingPerm) {
          const permId = pendingPerm.id;
          if (key.name === 'y') {
            pendingPerm = null;
            resolvePermission(permId, 'allow');
            draw();
            return;
          }
          if (key.name === 'a') {
            pendingPerm = null;
            resolvePermission(permId, 'always');
            draw();
            return;
          }
          if (key.name === 'n' || key.name === 'escape') {
            pendingPerm = null;
            resolvePermission(permId, 'deny');
            draw();
            return;
          }
          return;
        }
        if (key.ctrl && key.name === 'c') {
          if (busy && !cancelRequested) {
            cancelRequested = true;
            streamAbort?.abort();
            messages = [...messages, { role: 'assistant', text: 'Cancelling… (press Ctrl+C again to quit)', ts: Date.now() }];
            persist();
            draw();
            return;
          }
          cleanup();
          resolve();
          return;
        }
        if (settingsOpen) {
          handleSettingsKey(key);
          draw();
          return;
        }
        if (sessionsOpen) {
          const filtered = filterSessionsList(sessionsList, sessionsSearch);
          if (key.name === 'escape') {
            if (sessionsSearch.length > 0) {
              sessionsSearch = '';
              sessionsSel = 0;
            } else {
              sessionsOpen = false;
            }
            draw();
            return;
          }
          if (key.ctrl && key.name === 'n') {
            sessionsOpen = false;
            createNewTab();
            return;
          }
          if (key.ctrl && key.name === 'd' && filtered[sessionsSel]) {
            const target = filtered[sessionsSel];
            deleteTuiSession(target.id, opts.homeDir);
            refreshSessionsList();
            sessionsSel = Math.max(0, Math.min(sessionsSel, Math.max(0, filterSessionsList(sessionsList, sessionsSearch).length - 1)));
            draw();
            return;
          }
          if (key.name === 'up' && filtered.length > 0) {
            sessionsSel = (sessionsSel - 1 + filtered.length) % filtered.length;
            draw();
            return;
          }
          if (key.name === 'down' && filtered.length > 0) {
            sessionsSel = (sessionsSel + 1) % filtered.length;
            draw();
            return;
          }
          if ((key.name === 'return' || key.name === 'enter') && filtered[sessionsSel]) {
            openSessionById(filtered[sessionsSel].id);
            return;
          }
          if (key.name === 'backspace') {
            if (sessionsSearch.length > 0) {
              sessionsSearch = sessionsSearch.slice(0, -1);
              sessionsSel = 0;
            }
            draw();
            return;
          }
          if (str && str.length === 1 && !key.ctrl && !key.meta) {
            sessionsSearch += str;
            sessionsSel = 0;
            draw();
          }
          return;
        }
        if (key.name === 'f1') {
          helpOpen = !helpOpen;
          draw();
          return;
        }
        if (helpOpen && key.name === 'escape') {
          helpOpen = false;
          draw();
          return;
        }
        if (key.ctrl && (key.name === 'm' || key.name === 'p')) {
          void openModelPicker();
          return;
        }
        if ((key.ctrl && key.name === ',') || key.sequence === '\x1c') {
          settingsOpen = true;
          settingsSel = 0;
          draw();
          return;
        }
        if (key.ctrl && key.name === 'o') {
          showContext = !showContext;
          draw();
          return;
        }
        if (key.ctrl && key.name === 'n') {
          createNewTab();
          return;
        }
        if (key.ctrl && key.name === 'w') {
          closeActiveTab();
          return;
        }
        if (key.meta && key.name && /^[1-9]$/.test(key.name)) {
          const idx = Number(key.name) - 1;
          if (idx < tabs.length) {
            syncTabOut();
            loadTabIn(idx);
            draw();
          }
          return;
        }
        if (key.ctrl && key.name === 'l') {
          draw();
          return;
        }
        const menu = currentMenu();
        if (providerPickerOpen) {
          if (key.name === 'escape') {
            providerPickerOpen = false;
            draw();
            return;
          }
          if (key.name === 'up' || key.name === 'k') {
            menuHi = (menuHi - 1 + CLI_PROVIDERS.length) % CLI_PROVIDERS.length;
            draw();
            return;
          }
          if (key.name === 'down' || key.name === 'j') {
            menuHi = (menuHi + 1) % CLI_PROVIDERS.length;
            draw();
            return;
          }
          if ((key.name === 'return' || key.name === 'enter') && CLI_PROVIDERS[menuHi]) {
            const p = CLI_PROVIDERS[menuHi];
            settings = { ...settings, baseUrl: p.baseUrl, model: '' };
            saveCliSettings(settings, opts.homeDir);
            providerPickerOpen = false;
            messages = [...messages, { role: 'assistant', text: `Provider set to ${p.label}${p.baseUrl ? ` (${p.baseUrl})` : ''}. Use /settings (Ctrl+,) to set API key, then /models (Ctrl+P) to discover models.`, ts: Date.now() }];
            persist();
          }
          draw();
          return;
        }
        if (modelPickerOpen) {
          if (key.name === 'escape') {
            modelPickerOpen = false;
            draw();
            return;
          }
          if (key.name === 'up' || key.name === 'k') {
            menuHi = (menuHi - 1 + Math.max(1, modelItems.length)) % Math.max(1, modelItems.length);
            draw();
            return;
          }
          if (key.name === 'down' || key.name === 'j') {
            menuHi = (menuHi + 1) % Math.max(1, modelItems.length);
            draw();
            return;
          }
          if ((key.name === 'return' || key.name === 'enter') && modelItems[menuHi]) {
            settings = { ...settings, model: modelItems[menuHi] };
            saveCliSettings(settings, opts.homeDir);
            modelPickerOpen = false;
          }
          draw();
          return;
        }
        if (menu && !menuDismissed) {
          if (key.name === 'up') {
            menuHi = (menuHi - 1 + menu.items.length) % menu.items.length;
            draw();
            return;
          }
          if (key.name === 'down') {
            menuHi = (menuHi + 1) % menu.items.length;
            draw();
            return;
          }
          if (key.name === 'escape') {
            setMenuDismissedFlag(true);
            draw();
            return;
          }
          if (key.name === 'return' || key.name === 'enter') {
            const item = menu.items[menuHi];
            if (item) {
              if (menu.title === 'Commands') {
                const needsArg = item.label === '/scan' || item.label === '/explain' || item.label === '/thinking';
                if (needsArg) {
                  input = `${item.label} `;
                  cursor = [...input].length;
                  setMenuDismissedFlag(true);
                  draw();
                } else {
                  const cmd = item.label;
                  input = '';
                  cursor = 0;
                  setMenuDismissedFlag(false);
                  draw();
                  await send(cmd, () => {
                    cleanup();
                    resolve();
                  });
                }
              } else {
                insertText(item.label);
              }
            }
            return;
          }
        }
        if (key.ctrl && key.name === 'a' || key.ctrl && key.name === 'e' || key.ctrl && key.name === 'u' || key.ctrl && key.name === 'k' || key.ctrl && key.name === 'left' || key.ctrl && key.name === 'right' || key.meta && key.name === 'backspace') {
          const next = handleLineEditKey(input, cursor, str, key);
          if (next) {
            input = next.input;
            cursor = next.cursor;
            if (next.resetMenu) {
              menuHi = 0;
              setMenuDismissedFlag(false);
            }
            draw();
          }
          return;
        }
        if ((key.name === 'up' || key.name === 'down') && !(menu && !menuDismissed)) {
          const entries = messages.filter((m) => m.role === 'user').map((m) => m.text);
          const step = stepPromptHistory(entries, histIdx, histStash, input, key.name);
          histIdx = step.histIdx;
          histStash = step.histStash;
          input = step.input;
          cursor = step.cursor;
          draw();
          return;
        }
        if (key.name === 'tab') {
          cycleEffort(1);
          draw();
          return;
        }
        if (key.name === 'pageup') {
          scrollOffset += 5;
          draw();
          return;
        }
        if (key.name === 'pagedown') {
          scrollOffset = Math.max(0, scrollOffset - 5);
          draw();
          return;
        }
        if (key.name === 'return' || key.name === 'enter') {
          const text = input;
          input = '';
          cursor = 0;
          histIdx = -1;
          histStash = '';
          scrollOffset = 0;
          draw();
          await send(text, () => {
            cleanup();
            resolve();
          });
          return;
        }
        const edited = handleLineEditKey(input, cursor, str, key);
        if (edited) {
          input = edited.input;
          cursor = edited.cursor;
          if (edited.resetMenu) {
            menuHi = 0;
            setMenuDismissedFlag(false);
          }
          draw();
          return;
        }
        if (str && str.length === 1 && !key.ctrl && !key.meta) {
          insertText(str);
        }
      })();
    };
    function setMenuDismissedFlag(v: boolean) {
      menuDismissed = v;
    }
    function insertText(text: string) {
      const next = applyMenuInsert(input, cursor, text);
      input = next.input;
      cursor = next.cursor;
      menuHi = 0;
      menuDismissed = false;
      draw();
    }
    function cleanup() {
      inputStream.off('data', onMouseData);
      keyStream.off('keypress', onKey);
      keyStream.end();
      output.off('resize', onResize);
      restore();
      inputStream.pause();
      inputStream.destroy();
    }
    keyStream.on('keypress', onKey);
  });
}
