import { ShieldCheck } from 'lucide-react';

export function TopBar({ llmMode }: { llmMode: string | undefined }) {
  return (
    <header className="topbar">
      <div>
        <div className="brand">
          <ShieldCheck size={24} className="accent-icon" />
          <h1>GateLoom</h1>
          <span className="pill">v0.1</span>
        </div>
        <p className="subtitle">
          Cross-file CI/CD &amp; container risk correlation (<code>.github/workflows/*.yml</code> ↔ <code>Dockerfile</code>) with deterministic patch re-verification &amp; SHA-256 audit chain.
        </p>
      </div>
      <div className="mode-box">
        <span className={`badge ${llmMode === 'live_llm' ? 'badge-green' : 'badge-slate'}`}>
          {llmMode ?? 'checking...'}
        </span>
      </div>
    </header>
  );
}
