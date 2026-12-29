import { useEffect, useState } from 'react';
import { Star } from 'lucide-react';
import { getRepoData, repoUrl } from '../lib/github';

const REFRESH_MS = 5 * 60 * 1000;

export function GitHubStars({ className = '' }: { className?: string }) {
  const [stars, setStars] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    const refresh = () => {
      getRepoData().then((repo) => {
        if (active) setStars(repo?.stargazers_count ?? null);
      });
    };
    refresh();
    const timer = window.setInterval(refresh, REFRESH_MS);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  return (
    <a
      href={repoUrl}
      target="_blank"
      rel="noopener noreferrer"
      className={`inline-flex items-center gap-1.5 rounded-xl border border-white/[0.12] bg-white/[0.04] px-3 py-1.5 text-xs text-muted backdrop-blur-md transition hover:border-amber/40 hover:bg-amber/[0.08] hover:text-text ${className}`}
      aria-label={
        stars === null
          ? 'View GateLoom on GitHub'
          : `GateLoom has ${stars.toLocaleString()} GitHub stars`
      }
      title="Live star count from the GitHub repository"
    >
      <Star size={13} className="text-amber" />
      <span className="font-mono text-[11px]" aria-live="polite">
        {stars === null ? 'Stars' : stars.toLocaleString()}
      </span>
    </a>
  );
}
