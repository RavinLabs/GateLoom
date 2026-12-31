import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { resolveProviderConfig, type ProviderConfig } from '../../config.js';
import { deleteKeychainSecret, getKeychainSecret, setKeychainSecret } from '../auth/keychain.js';
export type CliEffort = 'minimal' | 'low' | 'medium' | 'high' | 'xhigh' | 'max';
export const CLI_EFFORTS: CliEffort[] = ['minimal', 'low', 'medium', 'high', 'xhigh', 'max'];
export interface CliSettings {
  baseUrl: string;
  apiKey: string;
  apiKeyStoredInKeychain?: boolean;
  model: string;
  fastModel: string;
  strongModel: string;
  effort: CliEffort;
  showContext: boolean;
  showTimestamps: boolean;
  showTabBar: boolean;
  showHomeHints: boolean;
}
function shouldUseKeychain(homeDir?: string): boolean {
  return homeDir === undefined && process.env.GATELOOM_DISABLE_KEYCHAIN !== '1';
}
export function cliSettingsPath(homeDir: string = os.homedir()): string {
  return path.join(homeDir, '.gateloom', 'settings.json');
}
/** Loads ~/.gateloom/settings.json merged over env defaults and OS keychain (when enabled). */
export function loadCliSettings(homeDir?: string): CliSettings {
  const envCfg = resolveProviderConfig();
  const defaults: CliSettings = {
    baseUrl: envCfg.baseUrl,
    apiKey: envCfg.apiKey ?? '',
    model: envCfg.model,
    fastModel: envCfg.fastModel,
    strongModel: envCfg.strongModel,
    effort: 'medium',
    showContext: false,
    showTimestamps: false,
    showTabBar: true,
    showHomeHints: true,
  };
  try {
    const raw = fs.readFileSync(cliSettingsPath(homeDir), 'utf8');
    const parsed = JSON.parse(raw) as Partial<CliSettings>;
    const fileKey = typeof parsed.apiKey === 'string' ? parsed.apiKey : '';
    const keychainKey =
      !fileKey && shouldUseKeychain(homeDir) ? getKeychainSecret() : null;
    const apiKey = fileKey || keychainKey || defaults.apiKey;
    return {
      ...defaults,
      ...(typeof parsed.baseUrl === 'string' && parsed.baseUrl ? { baseUrl: parsed.baseUrl } : {}),
      ...(typeof parsed.model === 'string' && parsed.model ? { model: parsed.model } : {}),
      ...(typeof parsed.fastModel === 'string' ? { fastModel: parsed.fastModel } : {}),
      ...(typeof parsed.strongModel === 'string' ? { strongModel: parsed.strongModel } : {}),
      apiKey,
      ...(keychainKey || parsed.apiKeyStoredInKeychain ? { apiKeyStoredInKeychain: true } : {}),
      ...(parsed.effort && CLI_EFFORTS.includes(parsed.effort as CliEffort) ? { effort: parsed.effort as CliEffort } : {}),
      ...(typeof parsed.showContext === 'boolean' ? { showContext: parsed.showContext } : {}),
      ...(typeof parsed.showTimestamps === 'boolean' ? { showTimestamps: parsed.showTimestamps } : {}),
      ...(typeof parsed.showTabBar === 'boolean' ? { showTabBar: parsed.showTabBar } : {}),
      ...(typeof parsed.showHomeHints === 'boolean' ? { showHomeHints: parsed.showHomeHints } : {}),
    };
  } catch {
    const keychainKey = shouldUseKeychain(homeDir) ? getKeychainSecret() : null;
    return keychainKey ? { ...defaults, apiKey: keychainKey, apiKeyStoredInKeychain: true } : defaults;
  }
}
export function saveCliSettings(settings: CliSettings, homeDir?: string): void {
  const file = cliSettingsPath(homeDir);
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  let toWrite: CliSettings = { ...settings };
  if (shouldUseKeychain(homeDir)) {
    const trimmed = settings.apiKey.trim();
    if (trimmed) {
      const res = setKeychainSecret(trimmed);
      if (res.stored) {
        toWrite = { ...settings, apiKey: '', apiKeyStoredInKeychain: true };
      } else {
        delete toWrite.apiKeyStoredInKeychain;
      }
    } else {
      deleteKeychainSecret();
      toWrite = { ...settings, apiKey: '' };
      delete toWrite.apiKeyStoredInKeychain;
    }
  }
  fs.writeFileSync(file, JSON.stringify(toWrite, null, 2) + '\n', { encoding: 'utf8', mode: 0o600 });
}
const REASONING_MODEL_RE = /gpt-5|o[134]-|claude|gemini|deepseek.*(r1|reasoner|v3\.2)|qwq|thinking|nemotron.*(super|ultra|nano-3|3\.5)|grok-[34]|kimi|glm-4\.[567]|z1|minimax.*m[12]|magistral|phi-4.*reasoning|qwen3/;
export function slotModel(settings: CliSettings): string {
  const base = settings.model.trim();
  const fast = settings.fastModel.trim() || base;
  const strong = settings.strongModel.trim() || base;
  return settings.effort === 'minimal' || settings.effort === 'low'
    ? fast
    : settings.effort === 'medium'
      ? base
      : strong;
}
/** Builds the provider config for CLI/TUI calls from CLI settings + effort slot. */
export function providerConfigFromCliSettings(settings: CliSettings): ProviderConfig {
  const model = slotModel(settings);
  const reasoningEffort =
    REASONING_MODEL_RE.test(model.toLowerCase())
      ? settings.effort === 'minimal' || settings.effort === 'low'
        ? 'low'
        : settings.effort === 'medium'
          ? 'medium'
          : 'high'
      : undefined;
  const isLocal = /(^|\/\/)(localhost|127\.0\.0\.1)([:/]|$)/.test(settings.baseUrl);
  return {
    mode: settings.apiKey || isLocal ? 'live_llm' : 'deterministic_fallback',
    baseUrl: settings.baseUrl.replace(/\/$/, ''),
    apiKey: settings.apiKey || undefined,
    model,
    fastModel: settings.fastModel || model,
    strongModel: settings.strongModel || model,
    timeoutMs: 12000,
    maxCallsPerScan: 4,
    reasoningEffort,
  };
}
