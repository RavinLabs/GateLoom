/** Fixed, zero-interaction sci-fi loom watermark layer behind the frosted glass UI. */
export function AmbientBackdrop() {
  return (
    <div
      className="ambient-backdrop pointer-events-none fixed inset-0 -z-10 overflow-hidden select-none"
      aria-hidden="true"
    >
      {/* Slowly drifting blueprint wordmark watermarks */}
      <div className="ambient-marquee-row ambient-row-top font-mono">
        <span>GATELOOM · CROSS-FILE RISK GRAPH · CF-001 · CF-002 · CF-003 · SHA-256 RECEIPT · </span>
        <span>GATELOOM · CROSS-FILE RISK GRAPH · CF-001 · CF-002 · CF-003 · SHA-256 RECEIPT · </span>
      </div>
      <div className="ambient-marquee-row ambient-row-bottom font-mono">
        <span>GH-006 → DF-003 · DETERMINISTIC RULES · FIXED_VERIFIED · AUDIT CHAIN · </span>
        <span>GH-006 → DF-003 · DETERMINISTIC RULES · FIXED_VERIFIED · AUDIT CHAIN · </span>
      </div>

      {/* Signature woven gate diamond + cross-file signal pulses */}
      <svg
        className="ambient-loom-svg"
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
      >
        <defs>
          <linearGradient id="loom-emerald" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#34d399" stopOpacity="0" />
            <stop offset="50%" stopColor="#34d399" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#6ee7b7" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="loom-silver" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#cbd5e1" stopOpacity="0" />
            <stop offset="50%" stopColor="#cbd5e1" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#cbd5e1" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Giant etched gate diamond watermark */}
        <g className="ambient-gate-ring" transform="translate(720 450)">
          <rect
            x="-230"
            y="-230"
            width="460"
            height="460"
            rx="44"
            transform="rotate(45)"
            stroke="rgba(226,232,240,0.045)"
            strokeWidth="1"
          />
          <rect
            x="-170"
            y="-170"
            width="340"
            height="340"
            rx="32"
            transform="rotate(45)"
            stroke="rgba(52,211,153,0.055)"
            strokeWidth="1"
            strokeDasharray="6 14"
          />
          <circle r="310" stroke="rgba(226,232,240,0.03)" strokeWidth="1" strokeDasharray="2 18" />
        </g>

        {/* Static hairline loom rails (universal cross-file configuration mesh) */}
        <path
          d="M -40 240 C 360 240, 520 640, 720 450 S 1080 240, 1480 240"
          stroke="rgba(226,232,240,0.045)"
          strokeWidth="1"
        />
        <path
          d="M -40 660 C 360 660, 520 260, 720 450 S 1080 660, 1480 660"
          stroke="rgba(226,232,240,0.045)"
          strokeWidth="1"
        />
        <path
          d="M -40 450 L 1480 450"
          stroke="rgba(52,211,153,0.03)"
          strokeWidth="1"
          strokeDasharray="4 16"
        />

        {/* Animated emerald light packets traveling across the woven strands */}
        <path
          className="ambient-pulse-a"
          d="M -40 240 C 360 240, 520 640, 720 450 S 1080 240, 1480 240"
          stroke="url(#loom-emerald)"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <path
          className="ambient-pulse-b"
          d="M -40 660 C 360 660, 520 260, 720 450 S 1080 660, 1480 660"
          stroke="url(#loom-silver)"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <path
          className="ambient-pulse-c"
          d="M -40 450 L 1480 450"
          stroke="url(#loom-emerald)"
          strokeWidth="1.2"
          strokeLinecap="round"
        />

        {/* Minimal node anchors */}
        <g fill="#34d399" fillOpacity="0.22">
          <circle cx="720" cy="450" r="3" className="ambient-node-pulse" />
          <circle cx="340" cy="285" r="2" />
          <circle cx="1100" cy="615" r="2" />
        </g>
        <g fill="#cbd5e1" fillOpacity="0.16">
          <circle cx="340" cy="615" r="2" />
          <circle cx="1100" cy="285" r="2" />
        </g>
      </svg>
    </div>
  );
}
