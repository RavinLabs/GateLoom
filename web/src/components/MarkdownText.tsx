import type { ReactNode } from 'react';

function isSafeHref(url: string): boolean {
  return /^https?:\/\//i.test(url);
}

/** Renders inline markdown (**bold**, *italic*, ~~strike~~, `code`, [label](https://...)) as safe React nodes. */
function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const re = /(`[^`]+`|\*\*[^*]+\*\*|~~[^~]+~~|\*[^*\n]+\*|\[[^\]]+\]\([^)\s]+\))/g;
  let last = 0;
  let idx = 0;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    if (match.index > last) nodes.push(text.slice(last, match.index));
    const token = match[0];
    const key = `${keyPrefix}-${idx++}`;
    if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={key}
          style={{
            padding: '1px 5px',
            borderRadius: 5,
            background: 'rgba(148, 163, 184, 0.14)',
            color: '#7dd3fc',
            fontFamily: 'var(--font-mono)',
            fontSize: '0.92em',
          }}
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(<strong key={key} style={{ color: 'var(--text)', fontWeight: 600 }}>{renderInline(token.slice(2, -2), key)}</strong>);
    } else if (token.startsWith('~~') && token.endsWith('~~')) {
      nodes.push(<del key={key} style={{ color: 'var(--faint)' }}>{renderInline(token.slice(2, -2), key)}</del>);
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(<em key={key}>{renderInline(token.slice(1, -1), key)}</em>);
    } else if (token.startsWith('[')) {
      const m = token.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/);
      if (m && isSafeHref(m[2])) {
        nodes.push(
          <a key={key} href={m[2]} target="_blank" rel="noreferrer" style={{ color: 'var(--accent)', textDecoration: 'underline' }}>
            {m[1]}
          </a>
        );
      } else {
        nodes.push(token);
      }
    }
    last = match.index + token.length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('-')) return false;
  const cells = trimmed.replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
  return cells.length >= 2 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

function parseTableAlignments(line: string): Array<'left' | 'center' | 'right'> {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((raw) => {
      const c = raw.trim();
      if (c.startsWith(':') && c.endsWith(':')) return 'center';
      if (c.endsWith(':')) return 'right';
      return 'left';
    });
}

function splitTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());
}

function isTableStart(lines: string[], idx: number): boolean {
  return idx + 1 < lines.length && lines[idx].includes('|') && isTableSeparator(lines[idx + 1]);
}

function isHorizontalRule(line: string): boolean {
  return /^\s*(?:---+|\*\*\*+|___+)\s*$/.test(line);
}

/**
 * Fast, XSS-safe, streaming-friendly Markdown renderer using pure React elements
 * (never uses dangerouslySetInnerHTML). Handles unclosed code blocks and partial GFM tables mid-stream.
 */
export function MarkdownText({ text }: { text: string }) {
  if (!text) return null;
  const lines = text.split('\n');
  const blocks: ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Fenced code block (```lang ... ``` or unclosed mid-stream)
    if (line.trim().startsWith('```')) {
      const lang = line.trim().slice(3).trim();
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1; // skip closing ```
      blocks.push(
        <div
          key={`code-${i}`}
          style={{
            margin: '8px 0',
            borderRadius: 9,
            border: '1px solid var(--border)',
            background: '#0b0e14',
            overflow: 'hidden',
          }}
        >
          {lang && (
            <div style={{ padding: '4px 10px', fontSize: 10.5, color: 'var(--faint)', borderBottom: '1px solid var(--border)', fontFamily: 'var(--font-mono)' }}>
              {lang}
            </div>
          )}
          <pre
            style={{
              margin: 0,
              padding: '9px 11px',
              fontSize: 12,
              lineHeight: 1.5,
              color: '#e2e8f0',
              fontFamily: 'var(--font-mono)',
              overflowX: 'auto',
            }}
          >
            {codeLines.join('\n')}
          </pre>
        </div>
      );
      continue;
    }

    // Blank line
    if (!line.trim()) {
      i += 1;
      continue;
    }

    // Horizontal rule (---, ***, ___)
    if (isHorizontalRule(line)) {
      blocks.push(
        <hr
          key={`hr-${i}`}
          style={{
            margin: '10px 0',
            border: 'none',
            borderTop: '1px solid var(--border)',
          }}
        />,
      );
      i += 1;
      continue;
    }

    // GFM Table (handles streaming partial rows without trailing pipe)
    if (isTableStart(lines, i)) {
      const startIdx = i;
      const headers = splitTableRow(lines[i]);
      const aligns = parseTableAlignments(lines[i + 1]);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim() && lines[i].includes('|')) {
        rows.push(splitTableRow(lines[i]));
        i += 1;
      }
      blocks.push(
        <div
          key={`tbl-${startIdx}`}
          style={{
            margin: '10px 0',
            borderRadius: 10,
            border: '1px solid var(--border)',
            background: 'rgba(15, 23, 42, 0.45)',
            overflowX: 'auto',
            maxWidth: '100%',
          }}
        >
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5, lineHeight: 1.45 }}>
            <thead>
              <tr style={{ background: 'rgba(255, 255, 255, 0.04)', borderBottom: '1px solid var(--border)' }}>
                {headers.map((hCell, hi) => (
                  <th
                    key={hi}
                    style={{
                      padding: '7px 11px',
                      textAlign: aligns[hi] ?? 'left',
                      fontWeight: 600,
                      color: 'var(--text)',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {renderInline(hCell, `th-${startIdx}-${hi}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((rCells, ri) => (
                <tr
                  key={ri}
                  style={{
                    borderBottom: ri < rows.length - 1 ? '1px solid rgba(148, 163, 184, 0.12)' : 'none',
                    background: ri % 2 === 1 ? 'rgba(255, 255, 255, 0.015)' : 'transparent',
                  }}
                >
                  {headers.map((_, ci) => (
                    <td
                      key={ci}
                      style={{
                        padding: '6px 11px',
                        textAlign: aligns[ci] ?? 'left',
                        color: 'var(--muted)',
                        verticalAlign: 'top',
                      }}
                    >
                      {renderInline(rCells[ci] ?? '', `td-${startIdx}-${ri}-${ci}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    // Heading (# .. ######)
    const h = line.match(/^(#{1,6})\s+(.*)$/);
    if (h) {
      const level = h[1].length;
      const fontSize = level === 1 ? 16 : level === 2 ? 14.5 : level === 3 ? 13.5 : 12.5;
      blocks.push(
        <div key={`h-${i}`} style={{ fontSize, fontWeight: 650, color: 'var(--text)', margin: '8px 0 4px', lineHeight: 1.35 }}>
          {renderInline(h[2], `hi-${i}`)}
        </div>
      );
      i += 1;
      continue;
    }

    // Blockquote
    if (line.trim().startsWith('> ')) {
      const qLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('> ')) {
        qLines.push(lines[i].trim().slice(2));
        i += 1;
      }
      blocks.push(
        <blockquote
          key={`q-${i}`}
          style={{
            margin: '6px 0',
            padding: '4px 10px',
            borderLeft: '2px solid var(--accent)',
            color: 'var(--muted)',
          }}
        >
          {qLines.map((q, qi) => (
            <div key={qi}>{renderInline(q, `qi-${i}-${qi}`)}</div>
          ))}
        </blockquote>
      );
      continue;
    }

    // Unordered list (- / * / •)
    if (/^\s*[-*•]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*•]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*•]\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ul key={`ul-${i}`} style={{ margin: '5px 0', paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 3 }}>
          {items.map((it, ii) => (
            <li key={ii} style={{ lineHeight: 1.5 }}>{renderInline(it, `uli-${i}-${ii}`)}</li>
          ))}
        </ul>
      );
      continue;
    }

    // Ordered list (1. 2. ...)
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+\.\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ol key={`ol-${i}`} style={{ margin: '5px 0', paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 3 }}>
          {items.map((it, ii) => (
            <li key={ii} style={{ lineHeight: 1.5 }}>{renderInline(it, `oli-${i}-${ii}`)}</li>
          ))}
        </ol>
      );
      continue;
    }

    // Paragraph (join contiguous non-structural lines)
    const pLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].trim().startsWith('```') &&
      !isHorizontalRule(lines[i]) &&
      !isTableStart(lines, i) &&
      !/^(#{1,6})\s+/.test(lines[i]) &&
      !lines[i].trim().startsWith('> ') &&
      !/^\s*[-*•]\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i])
    ) {
      pLines.push(lines[i]);
      i += 1;
    }
    blocks.push(
      <p key={`p-${i}`} style={{ margin: '5px 0', lineHeight: 1.55 }}>
        {pLines.map((pl, pi) => (
          <span key={pi}>
            {pi > 0 && <br />}
            {renderInline(pl, `pi-${i}-${pi}`)}
          </span>
        ))}
      </p>
    );
  }

  return <div className="md-body">{blocks}</div>;
}
