import { useState, type FormEvent } from 'react';
import { ArrowUpRight, MessageSquareText } from 'lucide-react';
import { issuesUrl } from '../lib/github';
import { GlassSelect } from './GlassSelect';

const KINDS = ['Feedback', 'Bug report', 'Feature idea', 'Question'] as const;

export function FeedbackForm() {
  const [kind, setKind] = useState<string>(KINDS[0]);
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [draftUrl, setDraftUrl] = useState('');

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const body = `## ${kind}\n\n${details}\n\n---\nSent from the GateLoom website.`;
    const query = new URLSearchParams({ title: `[${kind}] ${title}`, body });
    const url = `${issuesUrl}/new?${query.toString()}`;
    setDraftUrl(url);
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <section id="feedback" className="section-band section-muted">
      <div className="container-site grid items-start gap-10 lg:grid-cols-[0.82fr_1.18fr] lg:gap-14">
        <div>
          <span className="kicker">
            <MessageSquareText size={14} /> Feedback &amp; support
          </span>
          <h2 className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-text sm:text-4xl">
            Help us make the checks sharper.
          </h2>
          <p className="mt-4 max-w-md text-base leading-7 text-muted">
            Report a finding, share a workflow edge case, or ask a question. Your note opens as a draft GitHub issue so the conversation stays with the project.
          </p>
          <p className="mt-5 max-w-md text-xs leading-6 text-faint">
            This static website does not store or send form data to a GateLoom server. You can review the draft in GitHub before posting it.
          </p>
        </div>

        <form className="surface-panel grid gap-5 p-6 sm:p-7" onSubmit={submit}>
          <div className="grid gap-2 text-sm font-medium text-text">
            <span>What is this about?</span>
            <GlassSelect
              label="What is this about?"
              value={kind}
              options={KINDS}
              onChange={setKind}
            />
          </div>
          <label className="grid gap-2 text-sm font-medium text-text">
            Short title
            <input
              className="form-control"
              required
              maxLength={120}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="What should we know?"
            />
          </label>
          <label className="grid gap-2 text-sm font-medium text-text">
            Details (up to 2,000 characters)
            <textarea
              className="form-control min-h-32 resize-y"
              required
              maxLength={2000}
              value={details}
              onChange={(event) => setDetails(event.target.value)}
              placeholder="Add context, steps to reproduce, or the result you expected."
            />
          </label>
          <div className="flex flex-wrap items-center gap-4 pt-1">
            <button type="submit" className="btn btn-primary">
              Continue to GitHub <ArrowUpRight size={15} />
            </button>
            {draftUrl && (
              <a
                className="text-sm text-accent underline underline-offset-4 hover:text-accent-strong"
                href={draftUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                Open issue draft
              </a>
            )}
          </div>
        </form>
      </div>
    </section>
  );
}
