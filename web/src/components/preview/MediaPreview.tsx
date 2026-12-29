import { useEffect, useMemo, useState } from 'react';
import { ExternalLink, Grid, ZoomIn, ZoomOut } from 'lucide-react';
import { createBlobUrl, createDataUrl, type PreviewFileData } from './previewUtils.ts';

export function ImagePreview({ file }: { file: PreviewFileData }) {
  const [zoom, setZoom] = useState(1);
  const [checker, setChecker] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);

  const src = useMemo(() => {
    const fallback = file.path.toLowerCase().endsWith('.svg') ? 'image/svg+xml' : 'image/png';
    return createDataUrl(file, file.mimeType || fallback);
  }, [file.path, file.content, file.encoding, file.mimeType]);

  useEffect(() => {
    setZoom(1);
    setLoadFailed(false);
  }, [file.path, file.content]);

  return (
    <div className="pv-img-wrap">
      <div className="pv-img-controls">
        <button
          type="button"
          className="pv-icon-btn"
          onClick={() => setZoom((z) => Math.max(0.25, +(z - 0.25).toFixed(2)))}
          aria-label="Zoom out"
        >
          <ZoomOut size={12} />
        </button>
        <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--muted)', minWidth: 42, textAlign: 'center' }}>
          {Math.round(zoom * 100)}%
        </span>
        <button
          type="button"
          className="pv-icon-btn"
          onClick={() => setZoom((z) => Math.min(4, +(z + 0.25).toFixed(2)))}
          aria-label="Zoom in"
        >
          <ZoomIn size={12} />
        </button>
        <button type="button" className="pv-icon-btn" onClick={() => setZoom(1)}>
          Fit
        </button>
        <button
          type="button"
          className={`pv-icon-btn ${checker ? 'active' : ''}`}
          style={{ marginLeft: 'auto' }}
          onClick={() => setChecker((v) => !v)}
          title="Toggle checkerboard background"
        >
          <Grid size={12} />
        </button>
      </div>
      <div className={`pv-img-canvas ${checker ? 'pv-img-checker' : ''}`}>
        {loadFailed ? (
          <div className="pv-mermaid-err">
            Could not decode image preview for <code>{file.path}</code>. Try switching to Raw (for SVG) or downloading the file.
          </div>
        ) : (
          <img
            src={src}
            alt={file.path}
            onError={() => setLoadFailed(true)}
            style={{
              maxWidth: zoom === 1 ? '100%' : 'none',
              maxHeight: zoom === 1 ? '100%' : 'none',
              minWidth: file.path.toLowerCase().endsWith('.svg') ? 96 : undefined,
              transform: zoom === 1 ? undefined : `scale(${zoom})`,
            }}
          />
        )}
      </div>
    </div>
  );
}

export function PdfPreview({ file }: { file: PreviewFileData }) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    const nextUrl = createBlobUrl(file, 'application/pdf');
    setUrl(nextUrl);
    return () => {
      window.setTimeout(() => URL.revokeObjectURL(nextUrl), 1500);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file.path, file.content, file.encoding, file.mimeType]);

  if (!url) return <div className="pv-loading">Loading PDF…</div>;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <div className="pv-img-controls">
        <span className="pv-meta">PDF Document</span>
        <a className="pv-icon-btn" href={url} target="_blank" rel="noreferrer">
          <ExternalLink size={12} /> Open tab
        </a>
      </div>
      <iframe className="pv-pdf-frame" src={url} title={`PDF preview of ${file.path}`} />
    </div>
  );
}
