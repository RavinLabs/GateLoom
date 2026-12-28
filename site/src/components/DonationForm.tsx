import { useState } from 'react';
import { Heart, Banknote, Repeat, Clock } from 'lucide-react';
import { sponsorsUrl } from '../lib/github';

interface DonationFormProps {
  className?: string;
}

/**
 * On-site donation form. Because the marketing site is static, the form
 * opens GitHub Sponsors (the real, supported way to fund GateLoom) in a new
 * tab with the selected amount pre-filled where possible. All UI is
 * keyboard-accessible and announces to screen readers.
 */
export function DonationForm({ className }: DonationFormProps) {
  const [amount, setAmount] = useState(25);
  const [interval, setInterval] = useState<'once' | 'monthly'>('once');
  const [status, setStatus] = useState<'idle' | 'opened' | 'error'>('idle');

  const handleDonate = (e: React.FormEvent) => {
    e.preventDefault();
    setStatus('opened');
    // GitHub Sponsors doesn't support amount pre-fill via query params, so we
    // open the sponsor page and let the user complete the donation there.
    window.open(sponsorsUrl, '_blank', 'noopener,noreferrer');
    setTimeout(() => setStatus('idle'), 2500);
  };

  return (
    <section
      className={`reveal overflow-hidden relative rounded-xl border border-white/10 bg-black/30 ${className || ''}`}
    >
      <div className="absolute inset-0 -z-10 bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNDAiIGhlaWdodD0iNDAiIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+PHBhdGggZmlsbD0iI2ZmZiIgZmlsbC1vcGFjaXR5PSIwLjAzIiBkPSJNMCAwdjQwaDQwVjB6TTQwIDQwSDBoLTQweiIvPjwvc3ZnPg==')] opacity-20" />
      <div className="relative container px-4 py-12 md:py-16 max-w-2xl mx-auto text-center">
        <div className="flex items-center justify-center gap-2 mb-6">
          <Heart size={20} className="text-red-400 animate-pulse" />
          <span className="text-xs font-bold uppercase tracking-wider text-faint">Support the project</span>
        </div>
        <h2 className="text-2xl font-bold text-text mb-2">Keep Gateloom open</h2>
        <p className="text-muted text-sm mb-10 max-w-lg mx-auto">
          GateLoom is MIT-licensed and free to use. Your donation helps fund
          CI/CD time, releases, and continued cross-file verification research.
        </p>

        <form onSubmit={handleDonate} className="space-y-6">
          {/* Amount */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {[10, 25, 50, 100, 250].map((val) => {
              const selected = amount === val;
              return (
                <button
                  key={val}
                  type="button"
                  onClick={() => setAmount(val)}
                  aria-pressed={selected}
                  className={`flex flex-col items-center justify-center gap-1 px-4 py-4 rounded-lg border transition-all font-semibold text-sm ${
                    selected
                      ? 'bg-accent text-[#00151f] border-accent shadow-[0_0_0_4px_rgba(125,211,252,0.25)]'
                      : 'bg-white/5 border-white/10 text-muted hover:border-white/20 hover:text-text'
                  }`}
                >
                  <span className={selected ? 'font-bold' : 'font-normal'}>${val}</span>
                  <span className="text-xs text-faint">{selected ? 'selected' : 'one-time'}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-4 px-4">
            <label className="flex items-center gap-2 cursor-pointer select-none text-sm text-muted">
              <input
                type="radio"
                name="interval"
                value="once"
                checked={interval === 'once'}
                onChange={() => setInterval('once')}
                className="accent-accent"
              />
              One-time
            </label>
            <label className="flex items-center gap-2 cursor-pointer select-none text-sm text-muted">
              <input
                type="radio"
                name="interval"
                value="monthly"
                checked={interval === 'monthly'}
                onChange={() => setInterval('monthly')}
                className="accent-accent"
              />
              <Repeat size={14} className="text-faint" />
              Monthly
              <Clock size={14} className="text-faint ml-1" />
            </label>
          </div>

          <div className="mt-2">
            <button
              type="submit"
              disabled={status === 'opened'}
              className="btn btn-primary w-full py-4 text-lg flex items-center justify-center gap-2 transition-all"
            >
              <Heart size={20} />
              {status === 'opened' ? 'Opening GitHub Sponsors…' : `Donate $${amount} (${interval === 'monthly' ? '/mo' : 'one-time'})`}
            </button>
            <p className="text-xs text-faint mt-3">
              Opens <a href={sponsorsUrl} target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">GitHub Sponsors</a>
              &nbsp;·&nbsp;No card stored on this site
            </p>
          </div>
        </form>

        <div className="mt-10 pt-8 border-t border-white/10 flex items-center justify-center gap-3 text-xs text-faint">
          <Banknote size={14} className="text-amber-400" />
          <span>Other ways to contribute:</span>
          <a href="https://github.com/RavinLabs/GateLoom/issues" target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">Open issues</a>
          <span className="text-white/30">/</span>
          <a href="https://github.com/RavinLabs/GateLoom" target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">Star the repo</a>
        </div>
      </div>
    </section>
  );
}
