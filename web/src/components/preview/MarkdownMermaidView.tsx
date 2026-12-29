import { useEffect, useRef, useState } from 'react';
import DOMPurify from 'dompurify';

interface MarkdownMermaidViewProps {
  content: string;
  standaloneMermaid?: boolean;
}

let mermaidInitialized = false;
let mermaidSeq = 0;

async function renderMermaidSvg(code: string): Promise<string> {
  const mermaid = (await import('mermaid')).default;
  if (!mermaidInitialized) {
    mermaid.initialize({
      startOnLoad: false,
      theme: 'dark',
      securityLevel: 'strict',
      fontFamily: 'ui-sans-serif, system-ui, sans-serif',
    });
    mermaidInitialized = true;
  }
  mermaidSeq += 1;
  const { svg } = await mermaid.render(`gl-mmd-${mermaidSeq}`, code);
  return DOMPurify.sanitize(svg, { USE_PROFILES: { svg: true, svgFilters: true } });
}

export function MarkdownMermaidView({ content, standaloneMermaid = false }: MarkdownMermaidViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [html, setHtml] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    async function run() {
      try {
        if (standaloneMermaid) {
          const svg = await renderMermaidSvg(content);
          if (!cancelled) {
            setHtml(`<div class="pv-mermaid-box">${svg}</div>`);
            setLoading(false);
          }
          return;
        }
        const { marked } = await import('marked');
        marked.setOptions({ gfm: true, breaks: false });
        const rawHtml = await marked.parse(content);
        const clean = DOMPurify.sanitize(rawHtml);
        if (cancelled) return;
        setHtml(clean);
        setLoading(false);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to render document.');
          setLoading(false);
        }
      }
    }

    void run();
    return () => {
      cancelled = true;
    };
  }, [content, standaloneMermaid]);

  // After Markdown HTML mounts, upgrade any ```mermaid code blocks into crisp SVG diagrams
  useEffect(() => {
    if (standaloneMermaid || loading || !html || !containerRef.current) return;
    const blocks = containerRef.current.querySelectorAll('pre > code.language-mermaid');
    if (blocks.length === 0) return;

    let cancelled = false;
    blocks.forEach((codeEl) => {
      const pre = codeEl.parentElement;
      if (!pre || pre.dataset.mermaidDone === '1') return;
      pre.dataset.mermaidDone = '1';
      const source = codeEl.textContent ?? '';
      const box = document.createElement('div');
      box.className = 'pv-mermaid-box';
      box.innerHTML = '<span class="pv-loading">Rendering diagram…</span>';
      pre.replaceWith(box);
      renderMermaidSvg(source)
        .then((svg) => {
          if (!cancelled) box.innerHTML = svg;
        })
        .catch((err) => {
          if (!cancelled) {
            const msg = err instanceof Error ? err.message : 'Invalid Mermaid syntax';
            box.innerHTML = `<div class="pv-mermaid-err">${DOMPurify.sanitize(msg)}</div>`;
          }
        });
    });

    return () => {
      cancelled = true;
    };
  }, [html, loading, standaloneMermaid]);

  if (loading) return <div className="pv-loading">Rendering {standaloneMermaid ? 'Mermaid diagram' : 'Markdown'}…</div>;
  if (error) return <div className="pv-mermaid-err">{error}</div>;

  return (
    <div
      ref={containerRef}
      className="pv-md"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
