import { useState, type FormEvent } from 'react';
import { ArrowUpRight, MessageSquareText } from 'lucide-react';
import { issuesUrl } from '../lib/github';

export function FeedbackForm() {
  const [kind, setKind] = useState('Feedback');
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
    <section id="feedback" className="section border-t border-white/[.06] bg-[#0c0d0f]">
      <div className="container grid items-start gap-12 lg:grid-cols-[.8fr_1.2fr]">
        <div>
          <span className="kicker"><MessageSquareText size={14} /> Feedback & support</span>
          <h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">Help us make the checks sharper.</h2>
          <p className="mt-4 max-w-md leading-7 text-muted">Report a finding, share a workflow edge case, or ask a question. Your note opens as a draft GitHub issue so the conversation stays with the project.</p>
          <p className="mt-5 text-xs leading-6 text-faint">This static website does not store or send form data to a GateLoom server. You can review the draft in GitHub before posting it.</p>
        </div>

        <form className="card grid gap-4 border-white/10 bg-[#111215] p-5 sm:p-6" onSubmit={submit}>
          <label className="grid gap-2 text-sm font-medium text-text">
            What is this about?
            <select className="form-control" value={kind} onChange={(event) => setKind(event.target.value)}>
              <option>Feedback</option><option>Bug report</option><option>Feature idea</option><option>Question</option>
            </select>
          </label>
          <label className="grid gap-2 text-sm font-medium text-text">
            Short title
            <input className="form-control" required maxLength={120} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="What should we know?" />
          </label>
          <label className="grid gap-2 text-sm font-medium text-text">
            Details
            <textarea className="form-control min-h-32 resize-y" required maxLength={8000} value={details} onChange={(event) => setDetails(event.target.value)} placeholder="Add context, steps to reproduce, or the result you expected." />
          </label>
          <button type="submit" className="btn btn-primary mt-1 justify-center sm:justify-self-start">Continue to GitHub <ArrowUpRight size={16} /></button>
          {draftUrl && <a className="text-sm text-accent underline underline-offset-4" href={draftUrl} target="_blank" rel="noopener noreferrer">Open the issue draft if a new tab did not appear</a>}
        </form>
      </div>
    </section>
  );
}
