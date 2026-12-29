import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { Check, Copy, Download, ExternalLink, FileBox, WrapText } from 'lucide-react';
import {
  classifyPreview,
  downloadPreviewFile,
  formatBytes,
  getExt,
  kindLabel,
  type PreviewFileData,
} from './preview/previewUtils.ts';
import { ImagePreview, PdfPreview } from './preview/MediaPreview.tsx';
import './preview/preview.css';

const MarkdownMermaidView = lazy(() =>
  import('./preview/MarkdownMermaidView.tsx').then((m) => ({ default: m.MarkdownMermaidView })),
);
const SpreadsheetView = lazy(() =>
  import('./preview/SpreadsheetView.tsx').then((m) => ({ default: m.SpreadsheetView })),
);
const DocxView = lazy(() =>
  import('./preview/DocxView.tsx').then((m) => ({ default: m.DocxView })),
);
const PptxView = lazy(() =>
  import('./preview/PptxView.tsx').then((m) => ({ default: m.PptxView })),
);

interface RsPreviewTabProps {
  activePath: string | null;
  githubUrl: string | null;
  activeContent: string | null;
  activeLines: string[];
  activeFlagged?: Set<number>;
  activeFile?: PreviewFileData | null;
}

export function RsPreviewTab({
  activePath,
  githubUrl,
  activeContent,
  activeLines,
  activeFlagged,
  activeFile,
}: RsPreviewTabProps) {
  const [viewMode, setViewMode] = useState<'rendered' | 'raw'>('rendered');
  const [wrap, setWrap] = useState(false);
  const [copied, setCopied] = useState(false);

  const fileData: PreviewFileData | null = useMemo(() => {
    if (activeFile && activeFile.path === activePath) return activeFile;
    if (activePath && activeContent !== null) {
      return { path: activePath, content: activeContent, encoding: 'utf8' };
    }
    return null;
  }, [activeFile, activePath, activeContent]);

  const ext = activePath ? getExt(activePath) : '';
  const kind = classifyPreview(activePath, fileData?.binary);
  const canToggleRaw =
    (kind === 'markdown' || kind === 'mermaid' || kind === 'svg' || kind === 'json' || (kind === 'spreadsheet' && fileData?.encoding !== 'base64')) &&
    fileData !== null;

  useEffect(() => {
    setViewMode('rendered');
  }, [activePath]);

  const formattedJsonLines = useMemo(() => {
    if (kind !== 'json' || !fileData || fileData.encoding === 'base64') return null;
    try {
      return JSON.stringify(JSON.parse(fileData.content), null, 2).split('\n');
    } catch {
      return null;
    }
  }, [kind, fileData]);

  const displayLines =
    kind === 'json' && viewMode === 'rendered' && formattedJsonLines
      ? formattedJsonLines
      : activeLines;

  const copyContent = () => {
    if (!fileData || fileData.encoding === 'base64') return;
    navigator.clipboard?.writeText(fileData.content).catch(() => undefined);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  const renderCodeLines = () => (
    <div
      className={`rs-preview ${wrap ? 'pv-code-wrap' : ''}`}
      role="region"
      aria-label={`Preview of ${activePath}`}
      style={{ border: 'none', borderRadius: 0, maxHeight: 'none', height: '100%' }}
    >
      {displayLines.map((line, i) => {
        const lineNo = i + 1;
        const flagged = activeFlagged?.has(lineNo);
        return (
          <div key={i} className={`rs-preview-line ${flagged ? 'rs-line-flagged' : ''}`}>
            <span className="rs-preview-lineno">{lineNo}</span>
            <span className="rs-preview-text">{line || ' '}</span>
          </div>
        );
      })}
    </div>
  );

  const renderBody = () => {
    if (!fileData) {
      return <p className="muted" style={{ padding: 16 }}>Select a file in the Files tab to preview.</p>;
    }
    if (viewMode === 'raw' && fileData.encoding !== 'base64') {
      return renderCodeLines();
    }
    switch (kind) {
      case 'image':
        return <ImagePreview file={fileData} />;
      case 'svg':
        return <ImagePreview file={{ ...fileData, mimeType: 'image/svg+xml' }} />;
      case 'pdf':
        return <PdfPreview file={fileData} />;
      case 'markdown':
        return (
          <Suspense fallback={<div className="pv-loading">Loading Markdown renderer…</div>}>
            <MarkdownMermaidView content={fileData.content} />
          </Suspense>
        );
      case 'mermaid':
        return (
          <Suspense fallback={<div className="pv-loading">Loading Mermaid renderer…</div>}>
            <MarkdownMermaidView content={fileData.content} standaloneMermaid />
          </Suspense>
        );
      case 'spreadsheet':
        return (
          <Suspense fallback={<div className="pv-loading">Loading spreadsheet viewer…</div>}>
            <SpreadsheetView file={fileData} />
          </Suspense>
        );
      case 'docx':
        return (
          <Suspense fallback={<div className="pv-loading">Loading DOCX viewer…</div>}>
            <DocxView file={fileData} />
          </Suspense>
        );
      case 'pptx':
        return (
          <Suspense fallback={<div className="pv-loading">Loading PPTX viewer…</div>}>
            <PptxView file={fileData} />
          </Suspense>
        );
      case 'binary':
        return (
          <div className="pv-binary">
            <FileBox size={34} />
            <div>
              <strong style={{ color: 'var(--text)', display: 'block' }}>{activePath}</strong>
              <span className="muted">
                Binary format ({kindLabel(kind, ext)})
                {fileData.size ? ` · ${formatBytes(fileData.size)}` : ''}
              </span>
            </div>
            <button type="button" className="btn btn-primary" onClick={() => downloadPreviewFile(fileData)}>
              <Download size={13} /> Download file
            </button>
          </div>
        );
      default:
        return renderCodeLines();
    }
  };

  return (
    <div className="pv-shell">
      <div className="pv-head">
        <div className="pv-path-row">
          <code className="pv-path" title={activePath ?? undefined}>{activePath ?? '—'}</code>
          {activePath && <span className="pv-badge">{kindLabel(kind, ext)}</span>}
        </div>
        <div className="pv-toolbar">
          <span className="pv-meta">
            {fileData?.size !== undefined
              ? formatBytes(fileData.size)
              : fileData && fileData.encoding !== 'base64'
                ? `${activeLines.length} lines`
                : ''}
          </span>
          {canToggleRaw && (
            <div className="pv-seg" role="group" aria-label="Preview mode">
              <button
                type="button"
                className={`pv-seg-btn ${viewMode === 'rendered' ? 'active' : ''}`}
                onClick={() => setViewMode('rendered')}
              >
                Rendered
              </button>
              <button
                type="button"
                className={`pv-seg-btn ${viewMode === 'raw' ? 'active' : ''}`}
                onClick={() => setViewMode('raw')}
              >
                Raw
              </button>
            </div>
          )}
          {(kind === 'code' || viewMode === 'raw' || (kind === 'json' && viewMode === 'rendered')) && fileData && fileData.encoding !== 'base64' && (
            <button
              type="button"
              className={`pv-icon-btn ${wrap ? 'active' : ''}`}
              onClick={() => setWrap((v) => !v)}
              title="Toggle line wrap"
              aria-label="Toggle line wrap"
            >
              <WrapText size={12} />
            </button>
          )}
          {fileData && fileData.encoding !== 'base64' && (
            <button
              type="button"
              className="pv-icon-btn"
              onClick={copyContent}
              title="Copy content"
              aria-label="Copy content"
            >
              {copied ? <Check size={12} /> : <Copy size={12} />}
            </button>
          )}
          {fileData && (
            <button
              type="button"
              className="pv-icon-btn"
              onClick={() => downloadPreviewFile(fileData)}
              title="Download file"
              aria-label="Download file"
            >
              <Download size={12} />
            </button>
          )}
          {githubUrl && (
            <a className="pv-icon-btn" href={githubUrl} target="_blank" rel="noreferrer" title="Open on GitHub">
              <ExternalLink size={12} />
            </a>
          )}
        </div>
      </div>

      <div className="pv-stage">{renderBody()}</div>

      {activeFlagged && activeFlagged.size > 0 && (
        <p className="muted" style={{ margin: 0, flexShrink: 0 }}>
          Highlighted lines have findings ({[...activeFlagged].join(', ')}).
        </p>
      )}
    </div>
  );
}
