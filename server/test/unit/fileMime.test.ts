import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getFileExt,
  guessMimeType,
  isBinaryPreviewExt,
  looksBinaryBuffer,
  MAX_PREVIEW_BINARY_BYTES,
  MAX_PREVIEW_TEXT_BYTES,
} from '../../src/core/fileMime.js';

test('getFileExt extracts lowercase extension from POSIX and Windows paths', () => {
  assert.equal(getFileExt('docs/GUIDE.MD'), 'md');
  assert.equal(getFileExt('C:\\repo\\assets\\logo.PNG'), 'png');
  assert.equal(getFileExt('Dockerfile'), '');
  assert.equal(getFileExt('archive.tar.gz'), 'gz');
  assert.equal(getFileExt('.env'), 'env');
});

test('guessMimeType maps images, docs, spreadsheets, presentations, and code safely', () => {
  assert.equal(guessMimeType('a.png'), 'image/png');
  assert.equal(guessMimeType('a.svg'), 'image/svg+xml');
  assert.equal(guessMimeType('a.pdf'), 'application/pdf');
  assert.equal(guessMimeType('a.docx'), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  assert.equal(guessMimeType('a.xlsx'), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  assert.equal(guessMimeType('a.pptx'), 'application/vnd.openxmlformats-officedocument.presentationml.presentation');
  assert.equal(guessMimeType('a.csv'), 'text/csv');
  assert.equal(guessMimeType('a.mmd'), 'text/vnd.mermaid');
  assert.equal(guessMimeType('a.yml'), 'application/yaml');
  assert.equal(guessMimeType('a.unknownext'), 'text/plain');
});

test('isBinaryPreviewExt classifies binary formats vs text formats', () => {
  for (const p of ['x.png', 'x.jpg', 'x.webp', 'x.pdf', 'x.docx', 'x.xlsx', 'x.pptx', 'x.zip']) {
    assert.equal(isBinaryPreviewExt(p), true, `${p} should be binary`);
  }
  for (const p of ['x.svg', 'x.md', 'x.csv', 'x.json', 'x.ts', 'Dockerfile']) {
    assert.equal(isBinaryPreviewExt(p), false, `${p} should be text`);
  }
  assert.ok(MAX_PREVIEW_TEXT_BYTES >= 500_000);
  assert.ok(MAX_PREVIEW_BINARY_BYTES >= 8 * 1024 * 1024);
});

test('looksBinaryBuffer detects NUL bytes in first 4 KB only', () => {
  assert.equal(looksBinaryBuffer(Buffer.from('hello world\n', 'utf8')), false);
  assert.equal(looksBinaryBuffer(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0x0a])), true);
  const trailingNul = Buffer.alloc(5000, 0x61);
  trailingNul[4500] = 0x00;
  assert.equal(looksBinaryBuffer(trailingNul), false);
});
