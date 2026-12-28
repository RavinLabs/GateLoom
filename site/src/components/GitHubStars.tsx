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
      className={`inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs text-muted transition hover:border-amber-300/40 hover:text-text ${className}`}
      aria-label={stars === null ? 'View GateLoom on GitHub' : `GateLoom has ${stars.toLocaleString()} GitHub stars`}
      title="Live star count from the GitHub repository"
    >
      <Star size={14} className="text-amber-300" />
      <span className="font-mono" aria-live="polite">{stars === null ? 'Stars' : stars.toLocaleString()}</span>
    </a>
  );
}
