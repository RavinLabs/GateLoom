// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MarkdownText } from '../src/components/MarkdownText.tsx';

afterEach(cleanup);

describe('MarkdownText real-time streaming renderer', () => {
  it('renders headings, bold, inline code, bullet lists, and links safely', () => {
    const md = [
      '# Overview',
      '- **Scanning** `.github/workflows/*.yml`',
      '- Check [GateLoom](https://github.com/RavinLabs/GateLoom)',
      '- Unsafe [link](javascript:alert(1))',
    ].join('\n');
    const { container } = render(<MarkdownText text={md} />);
    expect(screen.getByText('Overview')).toBeTruthy();
    expect(container.querySelector('strong')?.textContent).toBe('Scanning');
    expect(container.querySelector('code')?.textContent).toBe('.github/workflows/*.yml');
    expect(container.querySelector('a')?.getAttribute('href')).toBe('https://github.com/RavinLabs/GateLoom');
    expect(container.querySelectorAll('a')).toHaveLength(1);
  });

  it('renders unclosed fenced code blocks gracefully mid-stream', () => {
    const partial = '```yaml\npermissions:\n  contents: read';
    const { container } = render(<MarkdownText text={partial} />);
    expect(screen.getByText('yaml')).toBeTruthy();
    expect(container.querySelector('pre')?.textContent).toContain('contents: read');
  });
});
