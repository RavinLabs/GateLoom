export type SessionRunStatus = 'idle' | 'running' | 'done' | 'stopped' | 'error';

// 4×4 GateLoom Loom-Orbit matrix (row-major 0..15):
//  0   1   2   3
//  4  [5] [6]  7
//  8  [9] [10] 11
// 12  13  14  15
// Outer 12 cells run dual opposing clockwise scanner probes (6-step half-period).
// Inner 2×2 cells cross-stitch in diagonal lockstep with the corner passes.
const ORBIT_INDEX = new Map<number, number>([
  [0, 0],
  [1, 1],
  [2, 2],
  [3, 3],
  [7, 4],
  [11, 5],
  [15, 6],
  [14, 7],
  [13, 8],
  [12, 9],
  [8, 10],
  [4, 11],
]);

const CORE_DIAG_A = new Set([5, 10]);
const CORE_DIAG_B = new Set([6, 9]);
const ORBIT_STEP_MS = 115;
const CELLS = Array.from({ length: 16 }, (_, i) => i);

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
    const gap = 1;
    const cell = Math.max(2, Math.floor((size - gap * 3) / 4));
    const dim = cell * 4 + gap * 3;
    return (
      <span
        className="ssg-grid"
        role="status"
        aria-label={title ?? 'Running'}
        title={title ?? 'Running…'}
        style={{ width: dim, height: dim, gap }}
      >
        {CELLS.map((i) => {
          const orbitStep = ORBIT_INDEX.get(i);
          if (orbitStep !== undefined) {
            const delay = -((orbitStep % 6) * ORBIT_STEP_MS);
            return (
              <i
                key={i}
                className="ssg-cell ssg-orbit"
                data-role="orbit"
                data-cell={i}
                style={{ width: cell, height: cell, animationDelay: `${delay}ms` }}
              />
            );
          }
          const isDiagA = CORE_DIAG_A.has(i);
          const coreDelay = isDiagA ? 0 : -(ORBIT_STEP_MS * 6);
          return (
            <i
              key={i}
              className={`ssg-cell ${isDiagA ? 'ssg-core-a' : CORE_DIAG_B.has(i) ? 'ssg-core-b' : ''}`}
              data-role="core"
              data-cell={i}
              style={{ width: cell, height: cell, animationDelay: `${coreDelay}ms` }}
            />
          );
        })}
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
