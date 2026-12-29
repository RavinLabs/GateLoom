/* Shared preview classification & binary helpers for Right Sidebar universal preview. */
export type PreviewKind =
  | 'markdown'
  | 'mermaid'
  | 'json'
  | 'image'
  | 'svg'
  | 'pdf'
  | 'spreadsheet'
  | 'docx'
  | 'pptx'
  | 'code'
  | 'binary';

export interface PreviewFileData {
  path: string;
  content: string;
  encoding?: 'utf8' | 'base64';
  mimeType?: string;
  size?: number;
  binary?: boolean;
}

export function getExt(filePath: string): string {
  const base = filePath.split(/[\\/]/).pop() ?? filePath;
  const dot = base.lastIndexOf('.');
  return dot >= 0 ? base.slice(dot + 1).toLowerCase() : '';
}

export function getFileName(filePath: string): string {
  return filePath.split(/[\\/]/).pop() ?? filePath;
}

export function classifyPreview(filePath: string | null, binary?: boolean): PreviewKind {
  if (!filePath) return 'code';
  const ext = getExt(filePath);
  if (ext === 'md' || ext === 'mdx' || ext === 'markdown') return 'markdown';
  if (ext === 'mmd' || ext === 'mermaid') return 'mermaid';
  if (ext === 'json') return 'json';
  if (ext === 'svg') return 'svg';
  if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'ico', 'avif'].includes(ext)) return 'image';
  if (ext === 'pdf') return 'pdf';
  if (['xlsx', 'xls', 'ods', 'csv', 'tsv'].includes(ext)) return 'spreadsheet';
  if (ext === 'docx') return 'docx';
  if (ext === 'pptx') return 'pptx';
  if (binary) return 'binary';
  return 'code';
}

export function kindLabel(kind: PreviewKind, ext: string): string {
  switch (kind) {
    case 'markdown': return 'Markdown';
    case 'mermaid': return 'Mermaid';
    case 'json': return 'JSON';
    case 'svg': return 'SVG';
    case 'image': return ext ? ext.toUpperCase() : 'Image';
    case 'pdf': return 'PDF';
    case 'spreadsheet': return ext ? ext.toUpperCase() : 'Sheet';
    case 'docx': return 'DOCX';
    case 'pptx': return 'PPTX';
    case 'binary': return ext ? ext.toUpperCase() : 'Binary';
    default: return ext ? ext.toUpperCase() : 'Text';
  }
}

export function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

export function toArrayBuffer(data: PreviewFileData): ArrayBuffer {
  if (data.encoding === 'base64') {
    const bytes = base64ToBytes(data.content);
    return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  }
  const encoded = new TextEncoder().encode(data.content);
  return encoded.buffer.slice(encoded.byteOffset, encoded.byteOffset + encoded.byteLength) as ArrayBuffer;
}

export function createDataUrl(data: PreviewFileData, fallbackMime: string): string {
  const mime = data.mimeType || fallbackMime;
  if (data.encoding === 'base64') {
    return `data:${mime};base64,${data.content}`;
  }
  if (mime === 'image/svg+xml') {
    const encoded = encodeURIComponent(data.content).replace(/'/g, '%27').replace(/"/g, '%22');
    return `data:image/svg+xml;charset=utf-8,${encoded}`;
  }
  return `data:${mime};charset=utf-8,${encodeURIComponent(data.content)}`;
}

export function createBlobUrl(data: PreviewFileData, fallbackMime: string): string {
  const mime = data.mimeType || fallbackMime;
  const blob = data.encoding === 'base64'
    ? new Blob([toArrayBuffer(data)], { type: mime })
    : new Blob([data.content], { type: mime });
  return URL.createObjectURL(blob);
}

export function formatBytes(bytes?: number): string {
  if (bytes === undefined || bytes < 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function downloadPreviewFile(data: PreviewFileData): void {
  const url = createBlobUrl(data, data.binary ? 'application/octet-stream' : 'text/plain');
  const a = document.createElement('a');
  a.href = url;
  a.download = getFileName(data.path);
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
