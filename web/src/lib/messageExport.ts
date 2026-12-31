/* Clean DOM-to-Markdown serializer and 1:1 visual PDF exporter for Composer assistant messages. */

function escapeMdCell(text: string): string {
  return text.replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();
}

function inlineChildren(node: Node): string {
  const parts: string[] = [];
  node.childNodes.forEach((child) => {
    if (child.nodeType === Node.TEXT_NODE) {
      parts.push(child.textContent ?? '');
      return;
    }
    if (child.nodeType !== Node.ELEMENT_NODE) return;
    const el = child as HTMLElement;
    const tag = el.tagName.toLowerCase();
    if (tag === 'button' || el.getAttribute('aria-hidden') === 'true') return;
    if (tag === 'br') {
      parts.push('\n');
      return;
    }
    if (tag === 'code') {
      parts.push(`\`${(el.textContent ?? '').replace(/`/g, '\\`')}\``);
      return;
    }
    if (tag === 'strong' || tag === 'b') {
      const inner = inlineChildren(el).trim();
      if (inner) parts.push(`**${inner}**`);
      return;
    }
    if (tag === 'em' || tag === 'i') {
      const inner = inlineChildren(el).trim();
      if (inner) parts.push(`*${inner}*`);
      return;
    }
    if (tag === 'a') {
      const text = inlineChildren(el).trim();
      const href = el.getAttribute('href') ?? '';
      parts.push(href ? `[${text || href}](${href})` : text);
      return;
    }
    parts.push(inlineChildren(el));
  });
  return parts.join('');
}

function tableToMarkdown(table: HTMLTableElement): string {
  const rows: string[][] = [];
  table.querySelectorAll('tr').forEach((tr) => {
    const cells: string[] = [];
    tr.querySelectorAll('th, td').forEach((cell) => {
      cells.push(escapeMdCell(cell.textContent ?? ''));
    });
    if (cells.length > 0) rows.push(cells);
  });
  if (rows.length === 0) return '';
  const cols = Math.max(...rows.map((r) => r.length));
  const pad = (r: string[]) => Array.from({ length: cols }, (_, i) => r[i] ?? '');
  const header = `| ${pad(rows[0]).join(' | ')} |`;
  const sep = `| ${Array.from({ length: cols }, () => '---').join(' | ')} |`;
  const body = rows.slice(1).map((r) => `| ${pad(r).join(' | ')} |`);
  return [header, sep, ...body].join('\n');
}

function blockToMarkdown(node: Node, out: string[]): void {
  if (node.nodeType === Node.TEXT_NODE) {
    const t = (node.textContent ?? '').replace(/\s+/g, ' ').trim();
    if (t) out.push(t);
    return;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return;
  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();
  if (tag === 'svg' || tag === 'style' || tag === 'script' || tag === 'button') return;
  if (el.getAttribute('aria-hidden') === 'true') return;

  if (/^h[1-6]$/.test(tag)) {
    const level = Number(tag[1]);
    const text = inlineChildren(el).replace(/\s+/g, ' ').trim();
    if (text) out.push(`${'#'.repeat(level)} ${text}`);
    return;
  }
  if (tag === 'table') {
    const md = tableToMarkdown(el as HTMLTableElement);
    if (md) out.push(md);
    return;
  }
  if (tag === 'pre') {
    const codeEl = el.querySelector('code');
    const langMatch = (codeEl?.className ?? '').match(/language-([\w-]+)/);
    const lang = langMatch ? langMatch[1] : '';
    const code = (codeEl?.textContent ?? el.textContent ?? '').replace(/\n$/, '');
    out.push(`\`\`\`${lang}\n${code}\n\`\`\``);
    return;
  }
  if (tag === 'ul' || tag === 'ol') {
    const items: string[] = [];
    el.querySelectorAll(':scope > li').forEach((li, idx) => {
      const text = inlineChildren(li).replace(/\s+/g, ' ').trim();
      if (text) items.push(tag === 'ol' ? `${idx + 1}. ${text}` : `- ${text}`);
    });
    if (items.length > 0) out.push(items.join('\n'));
    return;
  }
  if (tag === 'p') {
    const text = inlineChildren(el).replace(/\s+/g, ' ').trim();
    if (text) out.push(text);
    return;
  }

  // Recurse into generic containers (cards, sections, grids, OpenUI wrappers)
  const hasBlockChildren = Array.from(el.children).some((c) => {
    const ct = c.tagName.toLowerCase();
    return ['div', 'section', 'article', 'table', 'pre', 'ul', 'ol', 'p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6'].includes(ct);
  });
  if (hasBlockChildren) {
    el.childNodes.forEach((child) => blockToMarkdown(child, out));
  } else {
    const text = inlineChildren(el).replace(/\s+/g, ' ').trim();
    if (text) out.push(text);
  }
}

/** Converts the rendered Composer output DOM (including OpenUI Lang visuals) into clean Markdown. */
export function domToMarkdown(root: HTMLElement | null, fallbackText = ''): string {
  if (root) {
    const blocks: string[] = [];
    blockToMarkdown(root, blocks);
    const joined = blocks.map((b) => b.trim()).filter(Boolean).join('\n\n').trim();
    if (joined) return joined;
  }
  const cleanFallback = fallbackText.trim();
  if (/^\s*root\s*=\s*Stack\s*\(/.test(cleanFallback)) {
    return '';
  }
  return cleanFallback;
}

export function downloadMarkdownFile(markdown: string, filename = `gateloom-report-${Date.now()}.md`): void {
  const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Opens an isolated print window cloning the exact rendered DOM visuals and active styles,
 * preserving colors, cards, KPIs, tables, badges, and SVG charts for pixel-accurate PDF export.
 */
export function exportElementAsPdf(root: HTMLElement | null, title = 'GateLoom Report'): boolean {
  if (!root || typeof window === 'undefined') return false;
  const win = window.open('', '_blank', 'width=1024,height=768');
  if (!win) return false;

  const styles: string[] = [];
  document.querySelectorAll('link[rel="stylesheet"], style').forEach((node) => {
    styles.push(node.outerHTML);
  });

  const computedBg = getComputedStyle(document.body).backgroundColor || '#0b0f17';
  const computedFg = getComputedStyle(document.body).color || '#e2e8f0';

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${title.replace(/</g, '&lt;')}</title>
  ${styles.join('\n')}
  <style>
    @page { margin: 14mm; size: auto; }
    html, body {
      margin: 0;
      padding: 20px;
      background: ${computedBg} !important;
      color: ${computedFg} !important;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .gl-pdf-export-root { max-width: 100%; }
  </style>
</head>
<body>
  <div class="gl-pdf-export-root">${root.outerHTML}</div>
  <script>
    window.addEventListener('load', () => {
      setTimeout(() => { window.print(); }, 200);
    });
  </script>
</body>
</html>`;

  win.document.open();
  win.document.write(html);
  win.document.close();
  return true;
}
