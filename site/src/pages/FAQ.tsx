import { useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { ChevronDown, ChevronUp, Github, HelpCircle, Zap } from 'lucide-react';

interface LayoutContext {
  observe: (el: HTMLElement | null, id: string) => void;
  revealed: Set<string>;
  setRevealed: (v: Set<string>) => void;
}

const observe = (delay: number) => (el: HTMLElement | null) => {
  const ctx = useOutletContext<LayoutContext>();
  if (ctx) ctx.observe(el, `faq-${delay}`);
};

interface FAQItem {
  q: string;
  a: string;
}

export function FAQPage() {
  const [open, setOpen] = useState<Set<number>>(new Set([0]));

  const faqs: FAQItem[] = [
    {
      q: 'What is GateLoom?',
      a: 'GateLoom is an open-source (MIT) cross-file CI/CD and container risk verifier. It joins GitHub Actions workflows, Dockerfiles, and Compose files into one deterministic graph, finds compound risks single-file scanners miss, proposes verified patches, and seals every result with a SHA-256 audit receipt.',
    },
    {
      q: 'How is it different from `gh`, Zizmor, or Hadolint?',
      a: '`gh` manages GitHub (PRs, Actions, repos). Zizmor and Hadolint scan single files well. GateLoom is different because it correlates across files — linking workflow permissions and build-args to the Dockerfile that consumes them — then re-verifies every patch and produces a tamper-evident audit receipt.',
    },
    {
      q: 'What surfaces does GateLoom run on?',
      a: 'CLI + TUI (terminal), Electron desktop app, web dashboard, and MCP server. All share the same deterministic pipeline.',
    },
    {
      q: 'Does it require an LLM or API key?',
      a: 'No. GateLoom runs in deterministic_fallback mode with zero external keys. The LLM is advisory only and never decides validity or suppresses findings.',
    },
    {
      q: 'How do I download GateLoom?',
      a: 'Grab the CLI/TUI or desktop app directly from the GitHub Releases page (linked from the Download button), or build from source. All binaries are unsigned cross-OS packages.',
    },
    {
      q: 'Can I donate to support the project?',
      a: 'Yes. GateLoom is MIT-licensed and free. Use the GitHub Sponsors link on the site or in the footer to fund CI/CD time, releases, and continued research.',
    },
    {
      q: 'Is my code executed or scanned at runtime?',
      a: 'No. GateLoom statically parses configuration files via GitHub\'s public API. It never clones or executes repository code, and never runs untrusted code.',
    },
    {
      q: 'Where can I report issues or contribute?',
      a: 'Open issues on GitHub, browse the docs, or contribute via pull requests. See CONTRIBUTING.md and CODE_OF_CONDUCT.md in the repository.',
    },
  ];

  return (
    <div className="space-y-16">
      <section className="pt-24 pb-16 px-4">
        <div className="container max-w-3xl mx-auto text-center">
          <span className="reveal reveal-delay-1 inline-flex items-center gap-2 px-3 py-1 rounded-full border border-white/10 bg-black/30 text-xs font-bold text-accent uppercase tracking-wider">
            <HelpCircle size={14} /> FAQ
          </span>
          <h1 className="reveal reveal-delay-2 text-4xl md:text-5xl font-bold text-text leading-tight mt-4 mb-6">
            Frequently asked <br />
            questions
          </h1>
          <p className="reveal reveal-delay-3 text-lg text-muted leading-relaxed max-w-xl mx-auto">
            Everything you need to know about installing, using, and supporting
            GateLoom.
          </p>
        </div>
      </section>

      <section className="section" id="faq-list">
        <div className="container max-w-3xl mx-auto">
          <div className="space-y-3">
            {faqs.map((item, i) => {
              const isOpen = open.has(i);
              return (
                <div
                  key={i}
                  ref={observe(i + 1)}
                  className={`reveal card overflow-hidden transition-all ${isOpen ? 'border-accent/50 shadow-[0_0_0_1px_rgba(125,211,252,0.15)]' : ''}`}
                >
                  <button
                    onClick={() => {
                      if (isOpen) setOpen((prev) => { const n = new Set(prev); n.delete(i); return n; });
                      else setOpen((prev) => { const n = new Set(prev); n.add(i); return n; });
                    }}
                    className="w-full flex items-center justify-between p-6 text-left text-text font-medium hover:bg-white/5 transition-colors"
                    aria-expanded={isOpen}
                    aria-controls={`faq-${i}`}
                  >
                    <div className="flex items-center gap-3 flex-1">
                      <span className={`flex-shrink-0 w-6 h-6 rounded-full border border-white/10 flex items-center justify-center text-xs font-bold ${
                        isOpen ? 'text-accent border-accent' : 'text-faint'
                      }`}>{i + 1}</span>
                      {item.q}
                    </div>
                    {isOpen ? <ChevronUp size={18} className="text-muted" /> : <ChevronDown size={18} className="text-muted" />}
                  </button>
                  {isOpen && (
                    <div className="border-t border-white/10 pt-4 pb-6 text-sm text-muted leading-relaxed">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section className="section bg-black/20" id="get-help">
        <div className="container max-w-2xl mx-auto text-center">
          <div className="reveal card p-10 md:p-16 text-center">
            <div className="flex items-center justify-center gap-3 mb-4">
              <Zap size={20} className="text-accent" />
              <span className="text-xs font-bold uppercase tracking-wider text-faint">Still have questions?</span>
            </div>
            <h2 className="text-3xl font-bold text-text mb-4">Need help?</h2>
            <p className="text-muted mb-8 leading-relaxed">
              Browse the docs, open an issue, or join the discussion on
              GitHub. All support is community-driven and open.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <a href="https://github.com/RavinLabs/GateLoom/issues" target="_blank" rel="noopener noreferrer" className="btn btn-outline px-8 py-3">
                Open an issue <Github size={18} className="ml-1" />
              </a>
              <Link to="/docs" className="btn btn-ghost px-8 py-3">
                Read the docs
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
