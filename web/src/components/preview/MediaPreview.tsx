import { useEffect, useState } from 'react';
import { ExternalLink, Grid, ZoomIn, ZoomOut } from 'lucide-react';
import { createBlobUrl, type PreviewFileData } from './previewUtils.ts';

export function ImagePreview({ file }: { file: PreviewFileData }) {
  const [url, setUrl] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [checker, setChecker] = useState(true);

  useEffect(() => {
    const nextUrl = createBlobUrl(file, file.mimeType || 'image/png');
    setUrl(nextUrl);
    setZoom(1);
    return () => URL.revokeObjectURL(nextUrl);
  }, [file]);

  return (
    <div className="pv-img-wrap">
      <div className="pv-img-controls">
        <button type="button" className="pv-icon-btn" onClick={() => setZoom((z) => Math.max(0.25, +(z - 0.25).toFixed(2)))} aria-label="Zoom out">
          <ZoomOut size={12} />
        </button>
        <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--muted)', minWidth: 42, textAlign: 'center' }}>
          {Math.round(zoom * 100)}%
        </span>
        <button type="button" className="pv-icon-btn" onClick={() => setZoom((z) => Math.min(4, +(z + 0.25).toFixed(2)))} aria-label="Zoom in">
          <ZoomIn size={12} />
        </button>
        <button type="button" className="pv-icon-btn" onClick={() => setZoom(1)}>Fit</button>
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
        {url && (
          <img
            src={url}
            alt={file.path}
            style={{
              maxWidth: zoom === 1 ? '100%' : 'none',
              maxHeight: zoom === 1 ? '100%' : 'none',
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
    return () => URL.revokeObjectURL(nextUrl);
  }, [file]);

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
