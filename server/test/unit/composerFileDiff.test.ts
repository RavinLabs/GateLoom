import assert from 'node:assert/strict';
import test from 'node:test';
import { computeComposerFileChange } from '../../src/composer/fileDiff.js';

test('computeComposerFileChange handles newly created files with accurate line counts', () => {
  const res = computeComposerFileChange('/tmp/demo.ts', null, 'const a = 1;\nconst b = 2;\n');
  assert.equal(res.isNew, true);
  assert.equal(res.additions, 2);
  assert.equal(res.deletions, 0);
  assert.match(res.patch, /^--- \/dev\/null/m);
  assert.match(res.patch, /^\+\+\+ b\/demo\.ts/m);
  assert.match(res.patch, /^\+const a = 1;/m);
});

test('computeComposerFileChange computes minimal unified diff hunk for modified files', () => {
  const before = ['line 1', 'line 2', 'old line', 'line 4', 'line 5'].join('\n');
  const after = ['line 1', 'line 2', 'new line', 'extra line', 'line 4', 'line 5'].join('\n');
  const res = computeComposerFileChange('/repo/src/app.ts', before, after);
  assert.equal(res.isNew, false);
  assert.equal(res.additions, 2);
  assert.equal(res.deletions, 1);
  assert.match(res.patch, /@@ -\d+,\d+ \+\d+,\d+ @@/);
  assert.match(res.patch, /^-old line$/m);
  assert.match(res.patch, /^\+new line$/m);
  assert.match(res.patch, /^\+extra line$/m);
});

test('computeComposerFileChange returns empty patch when content is unchanged', () => {
  const res = computeComposerFileChange('/repo/same.txt', 'hello\nworld\n', 'hello\nworld\n');
  assert.equal(res.additions, 0);
  assert.equal(res.deletions, 0);
  assert.equal(res.patch, '');
});
