import assert from 'node:assert/strict';
import test from 'node:test';
import { extractTextFilesFromTarBuffer } from '../../src/scanner/supply-chain/tarballInspector.js';

function makeTarEntry(name: string, content: string): Buffer {
  const header = Buffer.alloc(512, 0);
  header.write(name, 0, Math.min(100, name.length), 'utf8');
  header.write(content.length.toString(8).padStart(11, '0') + '\0', 124, 12, 'utf8');
  header[156] = 48; // '0' regular file
  const data = Buffer.from(content, 'utf8');
  const padLen = (512 - (data.length % 512)) % 512;
  return Buffer.concat([header, data, Buffer.alloc(padLen, 0)]);
}

test('extractTextFilesFromTarBuffer extracts bounded text files and strips package/ prefix', () => {
  const tar = Buffer.concat([
    makeTarEntry('package/package.json', '{"name":"demo","scripts":{"postinstall":"echo ok"}}'),
    makeTarEntry('package/index.js', 'console.log("hi");\n'),
    makeTarEntry('package/image.png', 'binary'),
    Buffer.alloc(1024, 0),
  ]);

  const { files, truncated } = extractTextFilesFromTarBuffer(tar);
  assert.equal(truncated, false);
  assert.equal(files.length, 2);
  assert.equal(files[0].path, 'package.json');
  assert.equal(files[1].path, 'index.js');
});
