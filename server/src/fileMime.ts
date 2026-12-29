/* Shared MIME & binary detection for safe local + GitHub file previews. */
const MIME_BY_EXT: Record<string, string> = {
  // Images
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  bmp: 'image/bmp',
  ico: 'image/x-icon',
  svg: 'image/svg+xml',
  avif: 'image/avif',
  // Documents
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  odt: 'application/vnd.oasis.opendocument.text',
  rtf: 'application/rtf',
  // Spreadsheets
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ods: 'application/vnd.oasis.opendocument.spreadsheet',
  csv: 'text/csv',
  tsv: 'text/tab-separated-values',
  // Presentations
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  odp: 'application/vnd.oasis.opendocument.presentation',
  // Text / code
  md: 'text/markdown',
  mdx: 'text/markdown',
  markdown: 'text/markdown',
  mmd: 'text/vnd.mermaid',
  mermaid: 'text/vnd.mermaid',
  json: 'application/json',
  yml: 'application/yaml',
  yaml: 'application/yaml',
  xml: 'application/xml',
  html: 'text/html',
  htm: 'text/html',
  txt: 'text/plain',
  log: 'text/plain',
};

const BINARY_EXTS = new Set([
  'png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'ico', 'avif',
  'pdf',
  'doc', 'docx', 'odt',
  'xls', 'xlsx', 'ods',
  'ppt', 'pptx', 'odp',
  'zip', 'tar', 'gz', '7z', 'rar',
]);

export const MAX_PREVIEW_TEXT_BYTES = 500_000;
export const MAX_PREVIEW_BINARY_BYTES = 8 * 1024 * 1024;

export function getFileExt(filePath: string): string {
  const base = filePath.split(/[\\/]/).pop() ?? filePath;
  const dot = base.lastIndexOf('.');
  return dot >= 0 ? base.slice(dot + 1).toLowerCase() : '';
}

export function guessMimeType(filePath: string): string {
  return MIME_BY_EXT[getFileExt(filePath)] ?? 'text/plain';
}

export function isBinaryPreviewExt(filePath: string): boolean {
  return BINARY_EXTS.has(getFileExt(filePath));
}

export function looksBinaryBuffer(buf: Buffer): boolean {
  const probe = buf.subarray(0, Math.min(buf.length, 4096));
  for (let i = 0; i < probe.length; i += 1) {
    if (probe[i] === 0) return true;
  }
  return false;
}
