import { Renderer } from '@openuidev/react-lang';
import { extractOpenUiSource, gateloomLibrary, OpenUiActionContext } from './gateloomLibrary.tsx';

interface OpenUiOutputProps {
  text: string;
  streaming?: boolean;
  onActionPrompt?: (prompt: string) => void;
}

function escapeOpenUiString(s: string): string {
  return JSON.stringify(s);
}

/**
 * Converts plain/legacy text into valid OpenUI Lang statements so 100% of Composer
 * output renders through `@openuidev/react-lang`'s `<Renderer />` (no Markdown renderer).
 */
function wrapPlainAsOpenUi(raw: string): string {
  const lines = raw.split('\n');
  const nodes: string[] = [];
  const defs: string[] = [];
  let idx = 0;

  const pushNode = (expr: string) => {
    const id = `n${idx++}`;
    defs.push(`${id} = ${expr}`);
    nodes.push(id);
  };

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i += 1;
      continue;
    }
    if (line.trim().startsWith('```')) {
      const lang = line.trim().slice(3).trim();
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      pushNode(lang ? `CodeBlock(${escapeOpenUiString(codeLines.join('\n'))}, ${escapeOpenUiString(lang)})` : `CodeBlock(${escapeOpenUiString(codeLines.join('\n'))})`);
      continue;
    }
    if (/^\s*[-*•]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*•]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*•]\s+/, '').replace(/\*\*/g, '').replace(/`/g, '').trim());
        i += 1;
      }
      pushNode(`List([${items.map(escapeOpenUiString).join(', ')}], false)`);
      continue;
    }
    const heading = line.match(/^(#{1,4})\s+(.*)$/);
    if (heading) {
      pushNode(`Heading(${escapeOpenUiString(heading[2].replace(/\*\*/g, '').trim())}, ${heading[1].length})`);
      i += 1;
      continue;
    }
    pushNode(`Text(${escapeOpenUiString(line.replace(/\*\*/g, '').replace(/`/g, '').trim())})`);
    i += 1;
  }

  if (nodes.length === 0) return 'root = Stack([])';
  return [`root = Stack([${nodes.join(', ')}])`, ...defs].join('\n');
}

/**
 * Pure OpenUI Lang streaming renderer powered by `@openuidev/react-lang`.
 * Uses GateLoom's dark-mode component library for every assistant response — zero Markdown renderer.
 */
export function OpenUiOutput({ text, streaming = false, onActionPrompt }: OpenUiOutputProps) {
  // If narration prose precedes an OpenUI Lang block (e.g. "All data gathered.\nroot = Stack(...)"),
  // strip the leading prose so @openuidev/react-lang parses cleanly without errors.
  const rootMatch = text.match(/^[ \t]*root\s*=/m);
  const cleaned = rootMatch && rootMatch.index !== undefined ? text.slice(rootMatch.index) : text;
  const source = extractOpenUiSource(cleaned) ?? wrapPlainAsOpenUi(cleaned);
  return (
    <OpenUiActionContext.Provider value={onActionPrompt}>
      <div className="oui-root">
        <Renderer
          response={source}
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
