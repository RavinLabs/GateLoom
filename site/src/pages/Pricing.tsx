import { useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, Check, Cloud, Laptop, ShieldCheck, Users } from 'lucide-react';
import { Link } from 'react-router-dom';

type Cycle = 'monthly' | 'yearly';

const PLANS = [
  {
    id: 'free',
    name: 'Offline',
    badge: 'Active now · Free',
    icon: Laptop,
    tagline: 'For solo developers and privacy-strict setups on one machine.',
    price: { monthly: '$0', yearly: '$0' },
    unit: 'forever',
    featured: false,
    ctaLabel: 'Download free',
    ctaTo: '/download',
    ctaDisabled: false,
    features: [
      'Local CLI, TUI, and Electron desktop app (GitHub | Local switch)',
      '8-category universal rules (CF-001–CF-008) & 60 scans / 200k tokens monthly quota (GET /api/usage)',
      'GateLoom Secure Browser (SSRF-safe header audit A–F) & multi-format preview',
      'In-memory patch re-check, unified/split diff & SHA-256 receipts',
      'Bring your own AI key (BYOK) or local LLM',
    ],
  },
  {
    id: 'pro',
    name: 'Pro Cloud',
    badge: 'Coming soon',
    icon: Cloud,
    tagline: 'Affordable cloud sync and 24/7 PR checks for indie builders.',
    price: { monthly: '$5', yearly: '$4' },
    unit: 'per month',
    featured: true,
    ctaLabel: 'Coming soon',
    ctaTo: '',
    ctaDisabled: true,
    features: [
      'Everything in Offline, plus GitHub App OAuth login (zero PATs)',
      'Multi-device scan sync and Live Overview Dashboard',
      'Automated 24/7 GitHub PR webhooks',
      'Backed-up SHA-256 audit receipts in the cloud',
      '500 scans / 2M tokens monthly quota (GET /api/usage)',
    ],
  },
  {
    id: 'team',
    name: 'Team',
    badge: 'Coming soon',
    icon: Users,
    tagline: 'Shared history, blast-radius graph, and compliance for small teams.',
    price: { monthly: '$12', yearly: '$10' },
    unit: 'per seat / mo',
    featured: false,
    ctaLabel: 'Coming soon',
    ctaTo: '',
    ctaDisabled: true,
    features: [
      'Everything in Pro Cloud, with tenant-isolated GitHub App login',
      'Shared scans, findings, PR-style diffs & full-viewport Blast-Radius Graph',
      'Central org audit exports (audit.json / CSV) & Verify chain',
      'Super Admin Console (roles, plans, Level 2 browser toggle)',
      '5,000 scans / 20M tokens monthly quota (GET /api/usage)',
    ],
  },
] as const;

const NOTES = [
  {
    title: 'Self-hosting is always free',
    body: 'Deploy GateLoom on your own VPS under the Apache-2.0 license with zero subscription fees.',
  },
  {
    title: 'No lock-in or surprise bills',
    body: 'Cancel anytime, export your audit receipts and diffs, and keep scanning offline for free.',
  },
  {
    title: 'Built to stay affordable',
    body: 'Simple flat pricing designed for students, solo devs, and small engineering teams.',
  },
];

export function PricingPage() {
  const [cycle, setCycle] = useState<Cycle>('yearly');
  const reduceMotion = useReducedMotion();

  return (
    <>
      <section className="page-hero">
        <div className="container-site text-center">
          <span className="badge badge-accent mb-2">Free for now · Paid plans coming soon</span>
          <h1 className="mx-auto mt-3 max-w-3xl text-4xl font-semibold leading-[1.06] tracking-[-0.045em] text-text sm:text-6xl">
            Free offline. Affordable in the cloud.
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-base leading-7 text-muted sm:text-lg sm:leading-8">
            Everything is free to use right now. Paid plans with higher built-in AI usage quotas are coming soon.
          </p>

          <div className="mt-8 flex justify-center">
            <div
              className="glass-surface inline-flex items-center gap-1 rounded-2xl p-1.5"
              role="group"
              aria-label="Billing cycle"
            >
              {(['monthly', 'yearly'] as const).map((option) => {
                const active = cycle === option;
                return (
                  <button
                    key={option}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setCycle(option)}
                    className={`relative rounded-xl px-4 py-2 text-xs font-semibold capitalize transition-colors sm:text-sm ${
                      active ? 'text-accent' : 'text-muted hover:text-text'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="billing-cycle-pill"
                        transition={
                          reduceMotion
                            ? { duration: 0 }
                            : { type: 'spring', stiffness: 420, damping: 32 }
                        }
                        className="absolute inset-0 -z-10 rounded-xl border border-accent/30 bg-accent/[0.12] shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]"
                      />
                    )}
                    <span className="relative z-10 inline-flex items-center gap-2">
                      {option}
                      {option === 'yearly' && (
                        <span className="rounded-md border border-accent/30 bg-accent/15 px-1.5 py-0.5 font-mono text-[10px] text-accent">
                          Save 20%
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      <section className="section-band pt-6">
        <div className="container-site">
          <div className="grid items-stretch gap-5 lg:grid-cols-3">
            {PLANS.map((plan, index) => {
              const Icon = plan.icon;
              return (
                <article
                  key={plan.id}
                  className={`reveal flex h-full flex-col rounded-2xl p-6 sm:p-7 ${
                    plan.featured
                      ? 'glass-nav border-accent/40 shadow-[0_0_50px_rgba(16,185,129,0.14)]'
                      : 'card'
                  } ${index ? `reveal-delay-${index}` : ''}`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <span
                      className={`grid h-10 w-10 place-items-center rounded-xl border ${
                        plan.featured
                          ? 'border-accent/30 bg-accent/15 text-accent'
                          : 'border-white/12 bg-white/[0.05] text-text'
                      }`}
                    >
                      <Icon size={19} />
                    </span>
                    <span className={`badge ${plan.featured ? 'badge-accent' : 'border-white/12 bg-white/[0.04] text-muted'}`}>
                      {plan.badge}
                    </span>
                  </div>

                  <h2 className="mt-5 text-2xl font-semibold tracking-tight text-text">{plan.name}</h2>
                  <p className="mt-2 text-sm leading-6 text-muted">{plan.tagline}</p>

                  <div className="mt-6 flex items-baseline gap-2 border-y border-white/[0.08] py-5">
                    <span className="text-4xl font-semibold tracking-tight text-text">
                      {plan.price[cycle]}
                    </span>
                    <span className="font-mono text-xs text-faint">
                      {plan.unit}
                      {plan.id !== 'free' && cycle === 'yearly' ? ', billed yearly' : ''}
                    </span>
                  </div>

                  <ul className="mt-6 grid flex-1 gap-3 text-sm text-muted">
                    {plan.features.map((feature) => (
                      <li key={feature} className="flex items-start gap-2.5">
                        <Check size={16} className="mt-0.5 shrink-0 text-accent" />
                        <span>{feature}</span>
                      </li>
                    ))}
                  </ul>

                  {plan.ctaDisabled ? (
                    <button
                      type="button"
                      disabled
                      aria-disabled="true"
                      className="btn mt-7 w-full cursor-not-allowed border border-white/10 bg-white/[0.04] text-faint opacity-70"
                    >
                      {plan.ctaLabel}
                    </button>
                  ) : (
                    <Link
                      to={plan.ctaTo}
                      className={`btn mt-7 w-full ${plan.featured ? 'btn-primary' : 'btn-ghost'}`}
                    >
                      {plan.ctaLabel} <ArrowRight size={15} />
                    </Link>
                  )}
                </article>
              );
            })}
          </div>

          <div className="glass-surface mt-6 flex items-start gap-3 rounded-2xl border-accent/25 px-5 py-4 text-xs leading-6 text-muted sm:text-sm">
            <ShieldCheck size={18} className="mt-0.5 shrink-0 text-accent" />
            <p>
              <strong className="font-semibold text-text">How AI works right now vs. once pricing activates:</strong>{' '}
              Everything is free today. Right now, use your own LLM API key (BYOK) or connect a local LLM (such as Ollama or LM Studio). Core deterministic scans need no model key at all. Once paid plans activate, subscribers will unlock built-in monthly AI usage quotas with higher limits and zero key setup.
            </p>
          </div>
        </div>
      </section>

      <section className="pb-20 pt-4">
        <div className="container-site grid gap-5 md:grid-cols-3">
          {NOTES.map(({ title, body }) => (
            <article key={title} className="reveal card">
              <h3 className="text-base font-semibold text-text">{title}</h3>
              <p className="mt-2 text-sm leading-6 text-muted">{body}</p>
            </article>
          ))}
        </div>
      </section>
    </>
  );
}
