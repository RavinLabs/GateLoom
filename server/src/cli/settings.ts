import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { resolveProviderConfig, type ProviderConfig } from '../config.js';

export type CliEffort = 'minimal' | 'low' | 'medium' | 'high' | 'xhigh' | 'max';

export const CLI_EFFORTS: CliEffort[] = ['minimal', 'low', 'medium', 'high', 'xhigh', 'max'];

export interface CliSettings {
  baseUrl: string;
  apiKey: string;
  model: string;
  fastModel: string;
  strongModel: string;
  effort: CliEffort;
}

export function cliSettingsPath(homeDir: string = os.homedir()): string {
  return path.join(homeDir, '.gateloom', 'settings.json');
}

/** Loads ~/.gateloom/settings.json merged over env defaults (env remains the fallback source). */
export function loadCliSettings(homeDir?: string): CliSettings {
  const envCfg = resolveProviderConfig();
  const defaults: CliSettings = {
    baseUrl: envCfg.baseUrl,
    apiKey: envCfg.apiKey ?? '',
    model: envCfg.model,
    fastModel: envCfg.fastModel,
    strongModel: envCfg.strongModel,
    effort: 'medium',
  };
  try {
    const raw = fs.readFileSync(cliSettingsPath(homeDir), 'utf8');
    const parsed = JSON.parse(raw) as Partial<CliSettings>;
    return {
      ...defaults,
      ...(typeof parsed.baseUrl === 'string' && parsed.baseUrl ? { baseUrl: parsed.baseUrl } : {}),
      ...(typeof parsed.model === 'string' && parsed.model ? { model: parsed.model } : {}),
      ...(typeof parsed.fastModel === 'string' ? { fastModel: parsed.fastModel } : {}),
      ...(typeof parsed.strongModel === 'string' ? { strongModel: parsed.strongModel } : {}),
      ...(typeof parsed.apiKey === 'string' ? { apiKey: parsed.apiKey } : {}),
      ...(parsed.effort && CLI_EFFORTS.includes(parsed.effort as CliEffort) ? { effort: parsed.effort as CliEffort } : {}),
    };
  } catch {
    return defaults;
  }
}

export function saveCliSettings(settings: CliSettings, homeDir?: string): void {
  const file = cliSettingsPath(homeDir);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(settings, null, 2) + '\n', 'utf8');
}

const REASONING_MODEL_RE = /gpt-5|o1-|o3-|o4-|claude|gemini|deepseek.*(r1|reasoner)|qwq|thinking/;

export function slotModel(settings: CliSettings): string {
  const base = settings.model || 'gpt-4o-mini';
  const fast = settings.fastModel || base;
  const strong = settings.strongModel || base;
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
