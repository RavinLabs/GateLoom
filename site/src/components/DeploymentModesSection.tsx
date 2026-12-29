import { Cloud, Laptop, ShieldCheck } from 'lucide-react';

const ROWS = [
  [
    'GitHub authentication & private repos',
    'Optional local git / gh CLI on your machine (locked to Local when offline)',
    'One-click gateloom-security GitHub App OAuth (RS256 JWT + 1-hour tokens, zero PATs)',
  ],
  [
    'Workspace mode switch',
    'Desktop-only GitHub | Local sliding toggle below the logo',
    'Always GitHub App–only on Browser / VPS (local disk paths locked)',
  ],
  [
    'Team sharing & central history',
    'Isolated per person’s disk',
    'Whole team shares the same scans, findings, diffs & Blast-Radius Graph',
  ],
  [
    '24/7 automated GitHub webhooks',
    'Stops when your laptop sleeps',
    'Scans every PR automatically in the cloud & comments findings',
  ],
  [
    'Compliance / audit trail',
    'Local gateloom.db (can be lost/edited)',
    'Central, backed-up SHA-256 audit receipts for the whole org',
  ],
  [
    'Managed AI (no API key setup)',
    'Bring your own key (BYOK)',
    'Optional paid plan with built-in AI credits that works instantly',
  ],
  [
    'Privacy / zero cloud trust',
    'Best: nothing leaves your machine',
    'Config snippets & findings stored on the server you choose',
  ],
] as const;

export function DeploymentModesSection() {
  return (
    <section id="modes" className="section-band">
      <div className="container-site">
        <div className="section-header">
          <span className="kicker">Offline vs. Online</span>
          <h2>Solo on your laptop, or synced for your team.</h2>
          <p>
            If you only scan your own repos on one machine, Offline Mode is already enough. Step up to a shared VPS or online workspace when you need what one laptop cannot do alone.
          </p>
        </div>

        <div className="mb-6 grid gap-5 md:grid-cols-2">
          <article className="reveal card p-6 sm:p-7">
            <div className="flex items-center justify-between gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-xl border border-accent/25 bg-accent/10 text-accent">
                <Laptop size={19} />
              </span>
              <span className="badge badge-accent">Free · Local</span>
            </div>
            <h3 className="mt-5 text-xl font-semibold tracking-tight text-text">
              Offline (Electron / CLI)
            </h3>
            <p className="mt-2 text-sm leading-6 text-muted">
              Built for <strong className="font-medium text-text">solo developers</strong> and{' '}
              <strong className="font-medium text-text">privacy-strict users</strong>. No account required, nothing leaves your machine. Includes the desktop-only <strong className="font-medium text-text">GitHub | Local</strong> switch (locked to Local while offline).
            </p>
          </article>

          <article className="reveal reveal-delay-1 glass-nav rounded-2xl p-6 sm:p-7">
            <div className="flex items-center justify-between gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-xl border border-violet-400/25 bg-violet-400/10 text-violet-300">
                <Cloud size={19} />
              </span>
              <span className="badge border-violet-400/30 bg-violet-400/10 text-violet-300">
                Team · VPS / SaaS
              </span>
            </div>
            <h3 className="mt-5 text-xl font-semibold tracking-tight text-text">
              Online (VPS Login / Cloud)
            </h3>
            <p className="mt-2 text-sm leading-6 text-muted">
              Built for <strong className="font-medium text-text">teams and companies</strong> using the <strong className="font-medium text-text">GitHub App</strong> (OAuth + 1-hour installation tokens, strict tenant isolation), multi-device sync, automated PR webhooks, and shared audit history. Ships as a single non-root Docker container (Node 22 + SQLite WAL + live SSE) — no Redis or external database required.
            </p>
          </article>
        </div>

        <div className="reveal glass-surface overflow-x-auto rounded-2xl">
          <table className="w-full min-w-[700px] border-collapse text-left text-sm">
            <thead className="bg-white/[0.035]">
              <tr>
                <th
                  scope="col"
                  className="px-5 py-4 font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-faint"
                >
                  Need
                </th>
                <th
                  scope="col"
                  className="px-5 py-4 font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-accent"
                >
                  Offline (Local Electron / CLI)
                </th>
                <th
                  scope="col"
                  className="px-5 py-4 font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-violet-300"
                >
                  Online (VPS Login / SaaS)
                </th>
              </tr>
            </thead>
            <tbody>
              {ROWS.map(([need, offline, online]) => (
                <tr key={need} className="border-t border-white/[0.07]">
                  <th scope="row" className="px-5 py-4 font-medium text-text">
                    {need}
                  </th>
                  <td className="px-5 py-4 text-muted">{offline}</td>
                  <td className="px-5 py-4 text-text/90">{online}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-5 flex items-start gap-2.5 px-1 text-xs leading-6 text-faint">
          <ShieldCheck size={15} className="mt-1 shrink-0 text-accent" />
          <p>
            Today you can run GateLoom locally or self-host the server on your own VPS. Managed cloud hosting, team logins, automated PR webhooks, and optional AI credit plans describe the online SaaS model.
          </p>
        </div>
      </div>
    </section>
  );
}
