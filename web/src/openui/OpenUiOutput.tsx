import { Renderer } from '@openuidev/react-lang';
import { MarkdownText } from '../components/MarkdownText.tsx';
import { extractOpenUiSource, gateloomLibrary, OpenUiActionContext } from './gateloomLibrary.tsx';

interface OpenUiOutputProps {
  text: string;
  streaming?: boolean;
  onActionPrompt?: (prompt: string) => void;
}

/**
 * Renders live streaming OpenUI Lang via `@openuidev/react-lang`'s `<Renderer />`
 * using GateLoom's dark-mode component library. Falls back cleanly to `MarkdownText`
 * only for legacy saved messages or deterministic non-LLM responses.
 */
export function OpenUiOutput({ text, streaming = false, onActionPrompt }: OpenUiOutputProps) {
  const openUiSource = extractOpenUiSource(text);
  if (openUiSource) {
    return (
      <OpenUiActionContext.Provider value={onActionPrompt}>
        <div className="oui-root">
          <Renderer
            response={openUiSource}
            library={gateloomLibrary}
            isStreaming={streaming}
            onAction={(event) => {
              const params = (event?.params ?? {}) as { prompt?: unknown };
              const prompt = typeof params.prompt === 'string' && params.prompt.trim()
                ? params.prompt.trim()
                : event?.humanFriendlyMessage?.trim();
              if (prompt && onActionPrompt) onActionPrompt(prompt);
            }}
          />
        </div>
      </OpenUiActionContext.Provider>
    );
  }
  return <MarkdownText text={text} />;
}
