import { executeComposerMessage, type ComposerResponse } from '../../composer/service.js';
import type { RunStore } from '../../core/store.js';
import { providerConfigFromCliSettings, type CliSettings } from '../commands/settings.js';
export interface SendChatCtx {
  store: RunStore;
  settings: CliSettings;
  sessionId: string;
}
/**
 * Executes one chat message through the composer engine (same path as web/MCP)
 * and returns the full response. Local terminal = the user's own machine,
 * so local-path scans are allowed here.
 */
export async function sendChatMessage(text: string, ctx: SendChatCtx): Promise<ComposerResponse> {
  return executeComposerMessage(
    text.replace(/^!/, ''),
    { store: ctx.store, providerConfig: providerConfigFromCliSettings(ctx.settings), sessionId: ctx.sessionId },
    { githubToken: process.env.GITHUB_TOKEN, localPathsAllowed: true }
  );
}
