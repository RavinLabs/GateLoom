import { describe, expect, it } from 'vitest';
import {
  formatBytes,
  formatMonthRange,
  HEAT_COLORS,
  relativeTime,
  shortSource,
} from '../../src/components/overview/overviewUtils.ts';

describe('overviewUtils', () => {
  it('formats relative times across minutes, hours, yesterday, days, and old dates', () => {
    const now = Date.now();
    expect(relativeTime(new Date(now - 20_000).toISOString())).toBe('just now');
    expect(relativeTime(new Date(now - 12 * 60_000).toISOString())).toBe('12m ago');
    expect(relativeTime(new Date(now - 3 * 3_600_000).toISOString())).toBe('3h ago');
    expect(relativeTime(new Date(now - 26 * 3_600_000).toISOString())).toBe('Yesterday');
    expect(relativeTime(new Date(now - 6 * 86_400_000).toISOString())).toBe('6d ago');
    expect(relativeTime(new Date(now - 90 * 86_400_000).toISOString()).length).toBeGreaterThan(0);
  });

  it('shortens GitHub URLs and local source refs', () => {
    expect(shortSource('https://github.com/RavinLabs/GateLoom')).toBe('RavinLabs/GateLoom');
    expect(shortSource('local:/tmp/repo')).toBe('/tmp/repo');
  });

  it('formats byte sizes and UTC month ranges', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2.0 KB');
    expect(formatBytes(3 * 1024 * 1024)).toBe('3.00 MB');
    expect(formatMonthRange('', '2026-12-28')).toBe('');
    expect(formatMonthRange('2026-01-01', '2026-12-28')).toBe('Jan – Dec');
    expect(HEAT_COLORS).toHaveLength(5);
  });
});
