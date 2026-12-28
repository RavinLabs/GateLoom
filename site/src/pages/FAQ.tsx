import { ArrowRight, HelpCircle } from 'lucide-react';
import { Link } from 'react-router-dom';
import { issuesUrl } from '../lib/github';

const questions = [
  {
    question: 'What does GateLoom do?',
    answer: 'GateLoom reads GitHub Actions workflow files, Dockerfiles and Docker Compose configuration together. It looks for configured risks whose evidence crosses those files, then presents findings, candidate patches, a graph, a diff and an audit receipt.',
  },
  {
    question: 'Who is GateLoom for? Does everyone on a team need to join?',
    answer: 'It is for developers and security or release engineers responsible for CI pipelines and container builds. One person can use the CLI, terminal UI or desktop interface; a team can run a shared server. Other people do not need to join for an individual scan.',
  },
  {
    question: 'How is it different from GitHub Actions or a workflow linter?',
    answer: 'GitHub Actions runs workflows, and workflow linters inspect workflow files. GateLoom focuses on connecting workflow settings to Dockerfile and Compose configuration, then re-checking candidate patches. It complements single-file scanners, image vulnerability scanners and runtime monitoring.',
  },
  {
    question: 'Does GateLoom need an AI model or API key?',
    answer: 'No. The deterministic scanner runs without an LLM key. If a provider is configured, its model can explain or advise on findings, but it does not decide the rule result or suppress a finding. Any context sent to that provider is subject to that provider’s terms and data policy.',
  },
  {
    question: 'What does “verified patch” mean?',
    answer: 'GateLoom re-parses and re-scans the proposed configuration in memory. It checks that syntax is valid, the targeted configured rule cleared, and no new configured rule was triggered. That does not prove that the application runs correctly or that the system is fully secure; review the diff and run your own tests.',
  },
  {
    question: 'Does GateLoom execute repository code?',
    answer: 'No. Repository configuration is read and parsed statically. Local-path access on a server is opt-in. The scan does not clone a repository and execute its code.',
  },
  {
    question: 'Can I scan a private repository?',
    answer: 'Yes, through supported GitHub access. The web interface accepts a read-only token for a request or can use the GitHub CLI connection. The project documentation describes which credentials are used by each interface.',
  },
  {
    question: 'Are native desktop installers available?',
    answer: 'Installer files are published by a separate desktop release workflow and may not be attached to every release. The Downloads page checks GitHub and lists only assets that are actually present. You can also build the desktop app from source.',
  },
  {
    question: 'Is GateLoom a hosted scanning service?',
    answer: 'GateLoom is open-source software. This marketing site does not run scans. Use the CLI or desktop app locally, or deploy the server yourself; the repository includes deployment instructions and a Render blueprint.',
  },
  {
    question: 'How do I report a bug or suggest something?',
    answer: 'Use the feedback form on the home page or open a GitHub issue. The form fills a draft in GitHub; you can review it there before submitting.',
  },
];

export function FAQPage() {
  return (
    <>
      <section className="relative overflow-hidden border-b border-white/[.06] py-20 sm:py-24">
        <div className="hero-glow pointer-events-none absolute inset-0 -z-10" />
        <div className="container max-w-4xl">
          <span className="kicker"><HelpCircle size={14} /> Frequently asked questions</span>
          <h1 className="reveal mt-4 text-5xl font-semibold tracking-[-.045em] sm:text-6xl">Clear answers before you install.</h1>
          <p className="reveal reveal-delay-1 mt-5 max-w-2xl text-lg leading-8 text-muted">What GateLoom checks, who can use it, how the AI fits, and what its verification can and cannot tell you.</p>
        </div>
      </section>

      <section className="section">
        <div className="container max-w-3xl">
          <div className="grid gap-3">
            {questions.map((item, index) => (
              <details key={item.question} className="faq-item reveal card border-white/10 p-0" open={index === 0}>
                <summary className="cursor-pointer list-none px-5 py-5 font-medium text-text sm:px-6">{item.question}</summary>
                <p className="border-t border-white/[.07] px-5 py-5 text-sm leading-7 text-muted sm:px-6">{item.answer}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="section border-t border-white/[.06] bg-[#0c0d0f]">
        <div className="container max-w-3xl text-center">
          <h2 className="text-3xl font-semibold">Still have a question?</h2>
          <p className="mx-auto mt-3 max-w-xl leading-7 text-muted">Read the setup notes or ask in the public issue tracker.</p>
          <div className="mt-7 flex flex-wrap justify-center gap-3"><Link className="btn btn-primary" to="/docs">Read the docs <ArrowRight size={15} /></Link><a className="btn btn-ghost" href={issuesUrl} target="_blank" rel="noopener noreferrer">Open GitHub issues <ArrowRight size={15} /></a></div>
        </div>
      </section>
    </>
  );
}
