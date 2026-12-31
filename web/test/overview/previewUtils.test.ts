import { describe, expect, it } from 'vitest';
import { base64ToBytes, classifyPreview, createDataUrl, formatBytes, getExt, kindLabel, toArrayBuffer } from '../../src/components/preview/previewUtils.ts';

describe('previewUtils', () => {
  it('classifies all supported preview formats accurately', () => {
    expect(classifyPreview('README.md')).toBe('markdown');
    expect(classifyPreview('docs/arch.mmd')).toBe('mermaid');
    expect(classifyPreview('package.json')).toBe('json');
    expect(classifyPreview('logo.svg')).toBe('svg');
    expect(classifyPreview('shot.png', true)).toBe('image');
    expect(classifyPreview('photo.webp', true)).toBe('image');
    expect(classifyPreview('report.pdf', true)).toBe('pdf');
    expect(classifyPreview('data.xlsx', true)).toBe('spreadsheet');
    expect(classifyPreview('metrics.csv')).toBe('spreadsheet');
    expect(classifyPreview('spec.docx', true)).toBe('docx');
    expect(classifyPreview('deck.pptx', true)).toBe('pptx');
    expect(classifyPreview('archive.bin', true)).toBe('binary');
    expect(classifyPreview('Dockerfile')).toBe('code');
  });

  it('formats sizes, labels, and base64 buffers', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2.0 KB');
    expect(formatBytes(2 * 1024 * 1024)).toBe('2.00 MB');
    expect(kindLabel('markdown', getExt('README.md'))).toBe('Markdown');
    expect(kindLabel('spreadsheet', getExt('sheet.xlsx'))).toBe('XLSX');
    const bytes = base64ToBytes(btoa('hello'));
    expect(new TextDecoder().decode(bytes)).toBe('hello');
    const buf = toArrayBuffer({ path: 'a.txt', content: btoa('ok'), encoding: 'base64' });
    expect(new TextDecoder().decode(new Uint8Array(buf))).toBe('ok');
    expect(createDataUrl({ path: 'icon.svg', content: '<svg></svg>', encoding: 'utf8' }, 'image/svg+xml')).toContain('data:image/svg+xml;charset=utf-8,');
    expect(createDataUrl({ path: 'pic.png', content: 'AAAA', encoding: 'base64', mimeType: 'image/png' }, 'image/png')).toBe('data:image/png;base64,AAAA');
  });
});
