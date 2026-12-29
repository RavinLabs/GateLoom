export type SessionRunStatus = 'idle' | 'running' | 'done' | 'stopped' | 'error';

const DELAYS = [0, 110, 220, 330, 160, 270, 220, 330, 440];

export function SessionStatusGrid({
  status,
  size = 11,
  title,
}: {
  status: SessionRunStatus;
  size?: number;
  title?: string;
}) {
  if (status === 'idle') return null;
  if (status === 'running') {
    const cell = Math.max(2, Math.floor((size - 2) / 3));
    return (
      <span
        className="ssg-grid"
        role="status"
        aria-label={title ?? 'Running'}
        title={title ?? 'Running…'}
        style={{ width: cell * 3 + 2, height: cell * 3 + 2 }}
      >
        {DELAYS.map((delay, i) => (
          <i
            key={i}
            className="ssg-cell"
            style={{ width: cell, height: cell, animationDelay: `${delay}ms` }}
          />
        ))}
      </span>
    );
  }
  const color = status === 'done' ? '#4ade80' : status === 'stopped' ? '#fbbf24' : '#f87171';
  const label = status === 'done' ? 'Finished' : status === 'stopped' ? 'Stopped' : 'Error';
  return (
    <span
      className="ssg-dot"
      role="status"
      aria-label={title ?? label}
      title={title ?? label}
      style={{
        width: Math.max(6, Math.round(size * 0.62)),
        height: Math.max(6, Math.round(size * 0.62)),
        background: color,
        boxShadow: `0 0 8px ${color}88`,
      }}
    />
  );
}
