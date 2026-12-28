import readline from 'node:readline';
import { sendChatMessage } from './tuiActions.js';
import type { RunStore } from '../store.js';
import type { ScanRun } from '../types.js';
import { discoverModels } from '../llmDiscovery.js';
import {
  loadCliSettings,
  providerConfigFromCliSettings,
  saveCliSettings,
  slotModel,
  CLI_EFFORTS,
  type CliSettings,
} from './settings.js';
import { loadTuiSession, newTuiSession, saveTuiSession, sessionTitle, type TuiMessage } from './sessionStore.js';
import { renderTui, type TuiMenuState, type TuiSettingsOverlay } from './tuiRender.js';
import { buildContextLines, buildSettingsOverlay, buildTuiMenu } from './tuiMenus.js';
import { handleSettingsKey as handleSettingsKeyExternal } from './tuiSettingsKeys.js';
export interface ChatTuiOptions {
  store: RunStore;
  initialRun?: ScanRun;
  homeDir?: string;
}
/**
 * Full-screen chat TUI for GateLoom (same engine as the web Composer).
 * Works in any modern terminal: VS Code integrated terminal, Windows Terminal,
 * cmd/PowerShell (Windows), bash/zsh (Linux/macOS). Raw-mode key handling is
 * portable Node — no shell-specific scripts involved.
 */
export async function runChatTui(opts: ChatTuiOptions): Promise<void> {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw new Error(
      'TUI requires an interactive terminal. Open VS Code integrated terminal, Windows Terminal, or bash and run `gateloom --tui` there.'
    );
  }
  const { store } = opts;
  let settings = loadCliSettings(opts.homeDir);
  let session = loadTuiSession(opts.homeDir);
  let messages: TuiMessage[] = [...session.messages];
  let lastRun: ScanRun | undefined = opts.initialRun;
  if (opts.initialRun) {
    messages.push({
      role: 'assistant',
      text: `Scan ${opts.initialRun.id} complete — ${opts.initialRun.summary.totalFindings} finding(s), ${opts.initialRun.summary.fixedVerified} fixed+verified, ${opts.initialRun.summary.manualReview} manual review.`,
      ts: Date.now(),
    });
  }
  let input = '';
  let cursor = 0;
  let busy = false;
  let scrollOffset = 0;
  let showContext = true;
  let menuHi = 0;
  let menuDismissed = false;
  let modelPickerOpen = false;
  let modelItems: string[] = [];
  let modelBusy = false;
  let settingsOpen = false;
  let settingsSel = 0;
  let settingsEditing = false;
  let editBuffer = '';
  const color = Boolean(process.stdout.isTTY) && !process.env.NO_COLOR;
  const inputStream = process.stdin;
  const output = process.stdout;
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
      contextLines: contextLines(),
      menu: settingsOpen ? null : currentMenu(),
      settingsOverlay: settingsOverlay(),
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
  async function send(raw: string) {
    const text = raw.trim();
    if (!text || busy) return;
    messages = [...messages, { role: 'user', text, ts: Date.now() }];
    persist();
    busy = true;
    draw();
    try {
      const res = await sendChatMessage(text, { store, settings, sessionId: session.id });
      messages = [...messages, { role: 'assistant', text: res.reply, ts: Date.now() }];
      if (res.scan) lastRun = res.scan;
    } catch (err) {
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
          settings = s;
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
        close: () => {
          settingsOpen = false;
        },
        cycleEffort,
      },
      key
    );
    return true;
  }
  const restore = () => {
    if (inputStream.isTTY) inputStream.setRawMode(false);
    output.write('[?25h[?1049l');
  };
  output.write('[?1049h[?25l');
  inputStream.setRawMode(true);
  inputStream.resume();
  readline.emitKeypressEvents(inputStream);
  draw();
  await new Promise<void>((resolve) => {
    const onResize = () => draw();
    output.on('resize', onResize);
    const onKey = (str: string, key: readline.Key) => {
      void (async () => {
        if (key.ctrl && key.name === 'c') {
          cleanup();
          resolve();
          return;
        }
        if (settingsOpen) {
          handleSettingsKey(key);
          draw();
          return;
        }
        if (key.ctrl && key.name === 'm') {
          void openModelPicker();
          return;
        }
        if (key.ctrl && key.name === ',') {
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
          session = newTuiSession();
          messages = [];
          saveTuiSession(session, opts.homeDir);
          draw();
          return;
        }
        if (key.ctrl && key.name === 'l') {
          draw();
          return;
        }
        const menu = currentMenu();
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
          if (key.name === 'up' || key.name === 'k') {
            menuHi = (menuHi - 1 + menu.items.length) % menu.items.length;
            draw();
            return;
          }
          if (key.name === 'down' || key.name === 'j') {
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
              if (menu.title === 'Commands') insertText(item.label.startsWith('/scan') ? '/scan ' : `${item.label} `);
              else insertText(item.label);
            }
            draw();
            return;
          }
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
          scrollOffset = 0;
          draw();
          await send(text);
          return;
        }
        if (key.name === 'backspace' || key.name === 'delete') {
          if (cursor > 0) {
            input = input.slice(0, cursor - 1) + input.slice(cursor);
            cursor--;
            setMenuDismissedFlag(false);
          }
          draw();
          return;
        }
        if (key.name === 'left') {
          cursor = Math.max(0, cursor - 1);
          draw();
          return;
        }
        if (key.name === 'right') {
          cursor = Math.min(input.length, cursor + 1);
          draw();
          return;
        }
        if (key.name === 'home') {
          cursor = 0;
          draw();
          return;
        }
        if (key.name === 'end') {
          cursor = input.length;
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
      if (input.startsWith('/')) {
        input = text;
        cursor = input.length;
      } else if (/@[\w./-]*$/.test(input)) {
        input = input.replace(/@([\w./-]*)$/, `@${text} `);
        cursor = input.length;
      } else {
        input = input.slice(0, cursor) + text + input.slice(cursor);
        cursor += text.length;
      }
      setMenuDismissedFlag(false);
      draw();
    }
    function cleanup() {
      inputStream.off('keypress', onKey);
      output.off('resize', onResize);
      restore();
      inputStream.pause();
      inputStream.destroy();
    }
    inputStream.on('keypress', onKey);
  });
}
