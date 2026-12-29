import { useEffect, useState } from 'react';
import DOMPurify from 'dompurify';
import { toArrayBuffer, type PreviewFileData } from './previewUtils.ts';

export function DocxView({ file }: { file: PreviewFileData }) {
  const [html, setHtml] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    async function load() {
      try {
        const mammoth = await import('mammoth');
        const result = await mammoth.convertToHtml({ arrayBuffer: toArrayBuffer(file) });
        const clean = DOMPurify.sanitize(result.value);
        if (!cancelled) {
          setHtml(clean);
          setLoading(false);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to render Word document.');
          setLoading(false);
        }
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [file]);

  if (loading) return <div className="pv-loading">Rendering DOCX document…</div>;
  if (error) return <div className="pv-mermaid-err">{error}</div>;
  if (!html.trim()) return <div className="pv-loading">Document appears empty.</div>;

  return <div className="pv-md" dangerouslySetInnerHTML={{ __html: html }} />;
}
