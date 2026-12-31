/* Overview formatting helpers + heatmap palette. */
export function relativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const min = Math.floor(diffMs / 60_000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const days = Math.floor(hr / 24);
  if (days === 1) return 'Yesterday';
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}
export function shortSource(src: string): string {
  return src.replace(/^https:\/\/github\.com\//, '').replace(/^local:/, '');
}
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
export function formatMonthRange(from: string, to: string): string {
  if (!from || !to) return '';
  const fmt = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleString('en-US', { month: 'short', timeZone: 'UTC' });
  return `${fmt(from)} – ${fmt(to)}`;
}
export const HEAT_COLORS = ['#181d25', '#0c4a6e', '#0284c7', '#38bdf8', '#7dd3fc'];
