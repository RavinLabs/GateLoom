import { ArrowUpRight, ShieldCheck } from 'lucide-react';
import { repoUrl } from '../lib/github';

const SUITE_ROWS = [
  ['RavinLabs/Corridor-Audit (scan)', '6.78 s', '57/417 files · 500 OSV pkgs · 6 findings · audit valid'],
  ['RavinLabs/GateLoom (scan)', '6.24 s', '36/561 files · 500/918 OSV pkgs · 25 findings · audit valid'],
  ['AST CVE Reachability (Corridor-Audit)', '4.69 s', '4 CVEs → 1 reachable (zod), 3 direct-unreachable (75% noise cut)'],
  ['Supply-Chain Behavior (GateLoom server/)', '0.67 s', '118 source files · 0 findings'],
  ['Polyglot SAST (GateLoom server/src)', '0.96 s', '103 TS/JS files · 1 AST finding (cli/index.ts:151)'],
  ['CI Runner Hardening (3 workflows)', '0.66 s', '7 findings · 3 syntax-verified YAML patches'],
  ['npm Tarball Inspect (chalk / express)', '1.07–1.08 s', 'Zero execution · zero disk writes · 0 findings'],
  ['Trivy Image Scan (node:22-alpine)', '1.07 s', '62 real OS/layer CVEs (cached layer scan)'],
  ['Runtime Probe (github.com / owasp.org)', '1.88–2.36 s', 'Grade A (94) · 0 exposed paths'],
  ['Runtime Probe (huggingface.co)', '1.68 s', 'Grade B (88) · 0 exposed paths'],
  ['SSRF Matrix (127.0.0.1, IMDS, file://)', '0.61–0.64 s', '3 / 3 blocked (EXIT=1)'],
] as const;

export function BenchmarksSection() {
  return (
    <section className="section-band" id="benchmarks">
      <div className="container-site">
        <div className="section-header">
          <span className="kicker">
            <ShieldCheck size={14} /> Real published benchmarks
          </span>
          <h2>Measured live. Zero fabricated numbers.</h2>
          <p>
            Measured locally on <code>2026-12-30</code> · <code>Node v22.23.1</code> · <code>linux/x64</code> ·{' '}
            <code>Trivy v0.77.0</code> · loopback <code>127.0.0.1:8787</code> (excludes internet/TLS RTT) · commit{' '}
            <code>cf198b1</code>.
          </p>
        </div>

        <div className="reveal mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ['2.19–3.55 ms', 'Median loopback API latency (47/26 tools, 401/403 gates)'],
            ['75% cut', 'Corridor-Audit CVEs triaged via AST reachability (4 → 1)'],
            ['1.07 s', 'Cached node:22-alpine Trivy scan (62 real CVEs)'],
            ['20 / 20', 'Security module unit tests passing (645.9 ms)'],
          ].map(([value, label]) => (
            <div key={label} className="glass-surface rounded-2xl p-5">
              <p className="font-mono text-xl font-semibold text-accent">{value}</p>
              <p className="mt-1.5 text-xs leading-5 text-muted">{label}</p>
            </div>
          ))}
        </div>

        <div className="reveal glass-surface overflow-x-auto rounded-2xl">
          <table className="w-full min-w-[680px] border-collapse text-left text-sm">
            <thead className="bg-white/[0.035]">
              <tr>
                <th scope="col" className="px-5 py-3.5 font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-faint">
                  Real Target / Benchmark
                </th>
                <th scope="col" className="px-5 py-3.5 font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-accent">
                  Wall Clock
                </th>
                <th scope="col" className="px-5 py-3.5 font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-faint">
                  Observed Result
                </th>
              </tr>
            </thead>
            <tbody>
              {SUITE_ROWS.map(([target, time, result]) => (
                <tr key={target} className="border-t border-white/[0.07]">
                  <th scope="row" className="px-5 py-3.5 font-medium text-text">{target}</th>
                  <td className="px-5 py-3.5 font-mono text-xs text-green">{time}</td>
                  <td className="px-5 py-3.5 text-xs text-muted">{result}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <p className="mt-4 text-xs leading-6 text-faint">
          <strong>Honest benchmark notes:</strong> <code>facebook/react</code> hit Node <code>spawnSync</code>&apos;s default <code>1 MB</code> stdout buffer on <code>--json</code> (not a scanner crash); uncached <code>nginx:latest</code> hit the <code>120 s</code> Docker Hub pull timeout.{' '}
          <a
            className="text-accent underline-offset-4 hover:underline"
            href={`${repoUrl}/blob/main/docs/BENCHMARKS.md`}
            target="_blank"
            rel="noopener noreferrer"
          >
            Inspect full raw benchmark report <ArrowUpRight className="inline" size={12} />
          </a>
        </p>
      </div>
    </section>
  );
}
