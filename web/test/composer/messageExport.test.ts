// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { domToMarkdown } from '../../src/lib/messageExport.ts';

describe('domToMarkdown', () => {
  it('converts headings, tables, bold text, code blocks, and lists cleanly', () => {
    const root = document.createElement('div');
    root.innerHTML = `
      <h2>Security Summary</h2>
      <p>Status: <strong>Healthy</strong> with <code>0</code> critical issues.</p>
      <table>
        <thead><tr><th>Check</th><th>Result</th></tr></thead>
        <tbody><tr><td>HTTPS</td><td>Pass</td></tr></tbody>
      </table>
      <ul><li>Item one</li><li>Item two</li></ul>
      <pre><code class="language-bash">npm test</code></pre>
    `;
    const md = domToMarkdown(root, 'root = Stack([])');
    expect(md).toContain('## Security Summary');
    expect(md).toContain('**Healthy**');
    expect(md).toContain('`0`');
    expect(md).toContain('| Check | Result |');
    expect(md).toContain('| --- | --- |');
    expect(md).toContain('| HTTPS | Pass |');
    expect(md).toContain('- Item one');
    expect(md).toContain('```bash\nnpm test\n```');
    expect(md).not.toContain('root = Stack');
  });

  it('never leaks raw OpenUI Lang when DOM is empty', () => {
    expect(domToMarkdown(null, 'root = Stack([HeroBanner("X")])')).toBe('');
  });
});
