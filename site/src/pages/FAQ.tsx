import { ArrowRight, HelpCircle } from 'lucide-react';
import { Link } from 'react-router-dom';
import { issuesUrl } from '../lib/github';

const questions = [
  {
    question: 'What does GateLoom do?',
    answer:
      'GateLoom reads up to 60 prioritized files across 8 configuration categories in memory with zero cloning (plus 6 lockfiles, **/routes/**, and security code): CI/CD pipelines (GH-*, CI-*), containers & Compose (DF-*, DC-*), Kubernetes & Helm (K8S-*), IaC/Terraform (IAC-*), serverless & edge (SRV-*), package & supply chain (PKG-*, OSV-CVE), secrets & config hygiene (SEC-*, APP-*), and repo governance (GOV-*). It also includes TypeScript AST taint SAST, Trivy-backed container image scanning, SSRF-safe runtime/CSPM probing, cross-file chains (CF-001–CF-008), candidate patches, SARIF 2.1.0 export, and a SHA-256 audit receipt.',
  },
  {
    question: 'Who is GateLoom for? Does everyone on a team need to join?',
    answer:
      'It is for developers and security or release engineers responsible for CI pipelines and container builds. One person can use the CLI, terminal UI or desktop interface; a team can run a shared server. Other people do not need to join for an individual scan.',
  },
  {
    question: 'How is it different from GitHub Actions or a workflow linter?',
    answer:
      'GitHub Actions runs workflows, and single-file linters inspect one file type at a time. GateLoom connects evidence across all 8 cloud-native configuration categories, correlates risk chains, and re-checks candidate patches. It complements image vulnerability scanners and runtime monitoring.',
  },
  {
    question: 'Does GateLoom need an AI model or API key?',
    answer:
      'No. The deterministic scanner runs without an LLM key. If a provider is configured, its model can explain or advise on findings, but it does not decide the rule result or suppress a finding. Any context sent to that provider is subject to that provider’s terms and data policy.',
  },
  {
    question: 'What does “verified patch” mean?',
    answer:
      'GateLoom re-parses and re-scans the proposed configuration in memory. It checks that syntax is valid, the targeted configured rule cleared, and no new configured rule was triggered. That does not prove that the application runs correctly or that the system is fully secure; review the diff and run your own tests.',
  },
  {
    question: 'Does GateLoom execute repository code?',
    answer:
      'No. Repository configuration is read and parsed statically. Local-path access on a server is opt-in. The scan does not clone a repository and execute its code.',
  },
  {
    question: 'Can I scan a private repository?',
    answer:
      'Yes. In SaaS and Web mode, GateLoom connects through the gateloom-security GitHub App using OAuth and short-lived 1-hour installation tokens — zero PATs and no host gh CLI required. Your synced repository list is cached in SQLite for instant refresh (with background updates on push webhooks triggering automatic delta rescans). In offline CLI mode, GateLoom falls back cleanly to your local gh auth token and supports gateloom login to sync scans directly into your signed-in web tenant.',
  },
  {
    question: 'Are native desktop installers available?',
    answer:
      'Installer files are published by a separate desktop release workflow and may not be attached to every release. The Downloads page checks GitHub and lists only assets that are actually present. You can also build the desktop app from source.',
  },
  {
    question: 'Is GateLoom a hosted scanning service?',
    answer:
      'GateLoom is open-source software. This marketing site does not run scans. Use the CLI or desktop app locally, or deploy the server yourself; the repository includes deployment instructions and a Render blueprint.',
  },
  {
    question: 'What is the GateLoom Secure Browser (Level 1 vs. Level 2)?',
    answer:
      'Every workspace includes a built-in right-sidebar browser with Back/Forward/Reload/Home, Omnibox, Zoom (50%–200%), bookmarks, and per-user isolated history. Level 1 runs an SSRF-safe HTTP/TLS security header audit graded A–F (zero headless RAM cost). Super Admins can toggle Level 2 headless browser mode on VPS hosts with sufficient capacity, exposing 7 live browser tools to Composer.',
  },
  {
    question: 'Can GateLoom open a Pull Request automatically?',
    answer:
      'Yes. From Verified Patch Diff on any GitHub scan, click Create Pull Request (or let Composer invoke gateloom_github_create_pr). GateLoom creates a gateloom/fix-* branch using short-lived 1-hour GitHub App installation tokens, commits only verified patched files (strictly blocking secret paths like .env, *.pem, and *.key), and opens a real Pull Request on GitHub.',
  },
  {
    question: 'How is multi-tenant data encrypted and isolated?',
    answer:
      'Every SQLite query and every real-time SSE stream (/api/events) is strictly scoped by tenant_id. Optional enc:v2: AES-256-GCM envelope encryption (GATELOOM_DATA_KEY) derives a unique 256-bit key per tenant and binds tenant_id as GCM Additional Authenticated Data (AAD), so a copied row can never decrypt under another tenant. SQLite runs with PRAGMA foreign_keys = ON, PRAGMA secure_delete = ON, and 0o600 permissions, and API responses emit Grade-A headers (nosniff, X-Frame-Options: DENY, Referrer-Policy, Permissions-Policy, Cache-Control: no-store on sensitive routes, and HTTPS HSTS).',
  },
  {
    question: 'How are passwords, API keys, and Admin logins protected?',
    answer:
      'Regular users sign in with GitHub OAuth — zero passwords are stored, raw OAuth tokens are discarded immediately after profile lookup, and sessions store only SHA-256 token hashes (HttpOnly, SameSite=Lax, Secure over HTTPS). User BYOK LLM API keys live only in browser sessionStorage (cleared on tab close) and are never saved in SQLite or visible to admins. The decoupled Super Admin login verifies an SHA-256 email digest in constant time, a salted scrypt2 (N=32768) password hash via crypto.timingSafeEqual, and a replay-protected 6-digit RFC 6238 TOTP code with per-IP + global lockout. In SaaS mode, SSRF guards block private/loopback LLM and browser targets, and HMAC-SHA256 webhook verification is mandatory.',
  },
  {
    question: 'What cross-file risk chains does GateLoom detect?',
    answer:
      'GateLoom correlates CF-001 through CF-008 across all 8 categories: CI secrets/permissions/injection reaching Dockerfiles (CF-001–CF-003), public IaC exposure reaching privileged/root Kubernetes pods and root Dockerfiles (CF-004), permissive Serverless/Edge CORS or HTTP paired with hardcoded secrets (CF-005), CI remote shell execution compounding package supply-chain risk (CF-006), unpinned K8s :latest tags built from weak Dockerfiles (CF-007), and disabled TLS verification paired with plain HTTP endpoints (CF-008).',
  },
  {
    question: 'Why does Composer stream OpenUI Lang instead of plain Markdown?',
    answer:
      'GateLoom uses @openuidev/react-lang so every AI answer streams directly into interactive, dark-mode UI components — HeroBanner, circular StatRing scores, DonutChart/BarChart breakdowns, StepsTimeline, side-by-side CompareCard diffs, RepoCard grids, FindingCards, and clickable action Buttons that trigger real follow-up workflows. It uses strict Zod schemas with zero eval or raw HTML injection.',
  },
  {
    question: 'How does human-in-the-loop approval work in Composer?',
    answer:
      'Choose directly in the Composer dock between Ask for approval (confirms every file edit, command, PR, workflow, or browser action), Auto approve (default — runs routine work automatically and only prompts for serious or destructive tasks like create_pr, workflow dispatch, rm -rf, or force-push), and Full access (no prompts; secret-file, SSRF, and linkedRepo guardrails always remain enforced). When requirements are ambiguous, the agent can also pause via gateloom_ask_user to show clickable MCQ choices and a custom answer box.',
  },
  {
    question: 'Does GateLoom include SAST, container image scanning, and runtime checks?',
    answer:
      'Yes: TypeScript Compiler AST + taint SAST (gateloom sast / gateloom_ast_sast), container image OS/layer CVE scanning (gateloom image-scan / gateloom_scan_image — parses real Trivy JSON when trivy is installed with an honest static fallback otherwise), and SSRF-safe runtime/CSPM probing (gateloom runtime-probe / gateloom_runtime_probe). It does not run a kernel eBPF daemon or crawl full AWS/GCP/Azure IAM graphs.',
  },
  {
    question: 'How do I report a bug or suggest something?',
    answer:
      'Use the feedback form on the home page or open a GitHub issue. The form fills a draft in GitHub; you can review it there before submitting.',
  },
];

export function FAQPage() {
  return (
    <>
      <section className="page-hero">
        <div className="page-hero-glow pointer-events-none absolute inset-0 -z-10" />
        <div className="container-site max-w-4xl">
          <span className="kicker">
            <HelpCircle size={14} /> Frequently asked questions
          </span>
          <h1 className="mt-4 text-4xl font-semibold tracking-[-0.045em] text-text sm:text-6xl">
            Clear answers before you install.
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-7 text-muted sm:text-lg sm:leading-8">
            What GateLoom checks, who can use it, how the AI fits, and what its verification can and cannot tell you.
          </p>
        </div>
      </section>

      <section className="section-band">
        <div className="container-site max-w-3xl">
          <div className="grid gap-3">
            {questions.map((item, index) => (
              <details
                key={item.question}
                className="faq-item reveal glass-surface overflow-hidden rounded-2xl transition-colors open:border-accent/30"
                open={index === 0}
              >
                <summary className="cursor-pointer list-none px-6 py-5 text-[15px] font-medium text-text">
                  {item.question}
                </summary>
                <p className="border-t border-white/[0.07] px-6 py-5 text-sm leading-7 text-muted">
                  {item.answer}
                </p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="section-band section-muted">
        <div className="container-site max-w-3xl text-center">
          <h2 className="text-3xl font-semibold tracking-tight text-text">
            Still have a question?
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-base leading-7 text-muted">
            Read the setup notes or ask in the public issue tracker.
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link className="btn btn-primary" to="/docs">
              Read the docs <ArrowRight size={15} />
            </Link>
            <a
              className="btn btn-ghost"
              href={issuesUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              Open GitHub issues <ArrowRight size={15} />
            </a>
          </div>
        </div>
      </section>
    </>
  );
}
