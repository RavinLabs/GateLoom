import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { toArrayBuffer, type PreviewFileData } from './previewUtils.ts';

interface SlideItem {
  number: number;
  paragraphs: string[];
  notes: string[];
}

function extractXmlParagraphs(xml: string): string[] {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const pNodes = Array.from(doc.getElementsByTagNameNS('*', 'p'));
  const lines: string[] = [];
  for (const p of pNodes) {
    const tNodes = Array.from(p.getElementsByTagNameNS('*', 't'));
    const text = tNodes.map((t) => t.textContent ?? '').join('').trim();
    if (text) lines.push(text);
  }
  return lines;
}

export function PptxView({ file }: { file: PreviewFileData }) {
  const [slides, setSlides] = useState<SlideItem[]>([]);
  const [idx, setIdx] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    async function load() {
      try {
        const JSZip = (await import('jszip')).default;
        const zip = await JSZip.loadAsync(toArrayBuffer(file));
        const slidePaths = Object.keys(zip.files)
          .filter((p) => /^ppt\/slides\/slide\d+\.xml$/i.test(p))
          .sort((a, b) => {
            const na = Number(a.match(/slide(\d+)/i)?.[1] ?? 0);
            const nb = Number(b.match(/slide(\d+)/i)?.[1] ?? 0);
            return na - nb;
          });

        const parsed: SlideItem[] = [];
        for (let i = 0; i < slidePaths.length; i += 1) {
          const sp = slidePaths[i];
          const num = Number(sp.match(/slide(\d+)/i)?.[1] ?? i + 1);
          const xml = await zip.files[sp].async('text');
          const paragraphs = extractXmlParagraphs(xml);
          const noteFile = zip.files[`ppt/notesSlides/notesSlide${num}.xml`];
          const notes = noteFile ? extractXmlParagraphs(await noteFile.async('text')) : [];
          parsed.push({ number: num, paragraphs, notes });
        }

        if (!cancelled) {
          setSlides(parsed);
          setIdx(0);
          setLoading(false);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to parse presentation.');
          setLoading(false);
        }
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [file]);

  if (loading) return <div className="pv-loading">Rendering PPTX slides…</div>;
  if (error) return <div className="pv-mermaid-err">{error}</div>;
  if (slides.length === 0) return <div className="pv-loading">No slides found in presentation.</div>;

  const slide = slides[idx] ?? slides[0];
  const [title, ...body] = slide.paragraphs;

  return (
    <div className="pv-pptx-wrap">
      <div className="pv-pptx-bar">
        <button
          type="button"
          className="pv-icon-btn"
          disabled={idx === 0}
          onClick={() => setIdx((i) => Math.max(0, i - 1))}
        >
          <ChevronLeft size={13} /> Prev
        </button>
        <span className="pv-meta" style={{ marginRight: 0 }}>
          Slide {idx + 1} of {slides.length}
        </span>
        <button
          type="button"
          className="pv-icon-btn"
          disabled={idx >= slides.length - 1}
          onClick={() => setIdx((i) => Math.min(slides.length - 1, i + 1))}
        >
          Next <ChevronRight size={13} />
        </button>
      </div>
      <div style={{ flex: 1, overflow: 'auto' }}>
        <article className="pv-slide-card">
          <span className="pv-slide-num">Slide {slide.number}</span>
          {title ? <h3 className="pv-slide-title">{title}</h3> : <p className="pv-slide-line muted">(Untitled slide)</p>}
          {body.map((line, i) => (
            <p key={i} className="pv-slide-line">{line}</p>
          ))}
          {slide.notes.length > 0 && (
            <div className="pv-slide-notes">
              <strong>Speaker notes:</strong> {slide.notes.join(' ')}
            </div>
          )}
        </article>
      </div>
    </div>
  );
}
