import { repoUrl } from '../lib/github';

const ROWS = [
  ['Scan one file at a time', 'A common design', 'Scans up to 20 prioritized files across 8 config categories together'],
  ['Join configuration across files', 'Varies by tool', 'Models configured cross-file risk chains (CF-001–CF-003)'],
  ['Re-check candidate patches', 'Tool-dependent', 'Re-parse and re-scan against configured rules'],
  ['Use existing scanners', 'Core workflow', 'Complements them; does not replace CVE or runtime monitoring'],
];

export function ComparisonSection() {
  return (
    <section id="comparison" className="section-band section-muted">
      <div className="container-site">
        <div className="section-header">
          <span className="kicker">Where GateLoom fits</span>
          <h2>Connect existing checks instead of replacing them.</h2>
          <p>
            Use a focused tool for each job, then add a view of how CI and container configuration affect one another.
          </p>
        </div>
        <div className="glass-surface overflow-x-auto rounded-2xl">
          <table className="w-full min-w-[680px] border-collapse text-left text-sm">
            <thead className="bg-white/[0.035]">
              <tr>
                <th scope="col" className="px-5 py-4 font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-faint">
                  Capability
                </th>
                <th scope="col" className="px-5 py-4 font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-faint">
                  Typical single-file check
                </th>
                <th scope="col" className="px-5 py-4 font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-accent">
                  GateLoom
                </th>
              </tr>
            </thead>
            <tbody>
              {ROWS.map((row) => (
                <tr key={row[0]} className="border-t border-white/[0.07]">
                  <th scope="row" className="px-5 py-4 font-medium text-text">{row[0]}</th>
                  <td className="px-5 py-4 text-muted">{row[1]}</td>
                  <td className="px-5 py-4 text-text/90">{row[2]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-4 text-xs leading-6 text-faint">
          This describes GateLoom’s scope, not a feature-by-feature audit of every security product. It does not scan built images for CVEs or monitor running workloads.{' '}
          <a
            className="text-accent underline-offset-4 hover:underline"
            href={`${repoUrl}/blob/main/docs/COMPARISON.md`}
            target="_blank"
            rel="noopener noreferrer"
          >
            Read the detailed comparison
          </a>
          .
        </p>
      </div>
    </section>
  );
}
