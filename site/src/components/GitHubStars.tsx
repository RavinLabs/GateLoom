import { useEffect, useState } from 'react';
import { Star, GitBranch, AlertCircle, Code } from 'lucide-react';
import { getRepoData, repoUrl, issuesUrl } from '../lib/github';

interface GitHubStatsProps {
  className?: string;
}

/**
 * Real-time GitHub stars, issues & forks for RavinLabs/GateLoom.
 * Falls back gracefully when the API is unavailable.
 */
export function GitHubStars({ className }: GitHubStatsProps) {
  const [repo, setRepo] = useState<{ stars: number; issues: number; forks: number } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    getRepoData().then((data) => {
      if (!mounted) return;
      setLoading(false);
      if (data) {
        setRepo({
          stars: data.stargazers_count,
          issues: data.open_issues_count,
          forks: data.forks_count,
        });
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  return (
    <div
      className={`flex items-center gap-3 border border-white/10 bg-black/20 backdrop-blur-sm px-4 py-2 rounded-full text-xs font-mono text-muted transition-colors ${className || ''}`}
    >
      <a
        href={repoUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="flex items-center gap-2 hover:text-accent transition-colors"
        title="GateLoom on GitHub"
      >
        <GitBranch size={14} className="text-accent" />
        <span>GateLoom</span>
      </a>
      <span className="text-faint">/</span>
      <a
        href={repoUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="flex items-center gap-2 hover:text-accent transition-colors"
        title="Stars"
      >
        {loading ? (
          <span className="animate-pulse">•••</span>
        ) : (
          <>
            <Star size={14} className="text-yellow-400" />
            <span>{repo?.stars?.toLocaleString() ?? 0}</span>
          </>
        )}
      </a>
      <span className="text-faint">•</span>
      <a
        href={issuesUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="flex items-center gap-2 hover:text-accent transition-colors"
        title="Open issues"
      >
        {loading ? (
          <span className="animate-pulse">•••</span>
        ) : (
          <>
            <AlertCircle size={14} className="text-amber-400" />
            <span>{repo?.issues?.toLocaleString() ?? 0}</span>
          </>
        )}
      </a>
      <span className="text-faint">•</span>
      <span className="flex items-center gap-2 text-faint">
        <Code size={14} />
        <span>{repo?.forks?.toLocaleString() ?? 0}</span>
      </span>
    </div>
  );
}
