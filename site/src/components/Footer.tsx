import { Link } from 'react-router-dom';
import { Github, Star, Mail, ExternalLink, Code } from 'lucide-react';
import { repoUrl, issuesUrl, sponsorsUrl } from '../lib/github';

export function Footer() {
  return (
    <footer className="border-t border-white/10 bg-black">
      <div className="container px-4 py-12 md:py-16">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-10 mb-12">
          <div className="col-span-1 md:col-span-1">
            <div className="flex items-center gap-2 mb-4">
              <img src="/logo.svg" alt="" width="28" height="28" className="flex-shrink-0" />
              <span className="font-bold text-lg tracking-tight text-text">Gateloom</span>
            </div>
            <p className="text-sm text-muted leading-relaxed max-w-xs">
              Cross-file CI/CD &amp; container risk verification. Deterministic,
              verified, audited — MIT licensed.
            </p>
            <div className="mt-6 flex gap-3">
              <a href={repoUrl} target="_blank" rel="noopener noreferrer" className="p-2 rounded bg-white/5 border border-white/10 text-muted hover:text-accent hover:border-accent transition-colors" aria-label="GitHub">
                <Github size={18} />
              </a>
              <a href={sponsorsUrl} target="_blank" rel="noopener noreferrer" className="p-2 rounded bg-white/5 border border-white/10 text-red-400 hover:text-red-300 hover:border-red-400/50 transition-colors" aria-label="Sponsor">
                <Star size={18} />
              </a>
              <a href="mailto:hello@gateloom.dev" className="p-2 rounded bg-white/5 border border-white/10 text-muted hover:text-accent hover:border-accent transition-colors" aria-label="Email">
                <Mail size={18} />
              </a>
            </div>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-text uppercase tracking-wider mb-6">Product</h3>
            <ul className="space-y-3 text-sm text-muted">
              <li><Link to="/architecture" className="hover:text-accent transition-colors">System architecture</Link></li>
              <li><Link to="/features" className="hover:text-accent transition-colors">Features</Link></li>
              <li><Link to="/docs" className="hover:text-accent transition-colors">Documentation</Link></li>
              <li><a href={repoUrl} target="_blank" rel="noopener noreferrer" className="hover:text-accent transition-colors">CLI &amp; TUI</a></li>
              <li><a href={`${repoUrl}/releases/latest`} target="_blank" rel="noopener noreferrer" className="hover:text-accent transition-colors">Download</a></li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-text uppercase tracking-wider mb-6">Community</h3>
            <ul className="space-y-3 text-sm text-muted">
              <li><a href={issuesUrl} target="_blank" rel="noopener noreferrer" className="hover:text-accent transition-colors">Open issues</a></li>
              <li><a href={repoUrl} target="_blank" rel="noopener noreferrer" className="hover:text-accent transition-colors">Discussions</a></li>
              <li><a href={sponsorsUrl} target="_blank" rel="noopener noreferrer" className="hover:text-accent transition-colors">Sponsor</a></li>
              <li><a href="/faq" className="hover:text-accent transition-colors">FAQ</a></li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-text uppercase tracking-wider mb-6">Legal</h3>
            <ul className="space-y-3 text-sm text-muted">
              <li><a href="https://github.com/RavinLabs/GateLoom/blob/main/LICENSE" target="_blank" rel="noopener noreferrer" className="hover:text-accent transition-colors">MIT License</a></li>
              <li><a href="https://github.com/RavinLabs/GateLoom/blob/main/SECURITY.md" target="_blank" rel="noopener noreferrer" className="hover:text-accent transition-colors">Security policy</a></li>
              <li><a href="https://github.com/RavinLabs/GateLoom/blob/main/CODE_OF_CONDUCT.md" target="_blank" rel="noopener noreferrer" className="hover:text-accent transition-colors">Code of conduct</a></li>
              <li><a href="https://github.com/RavinLabs/GateLoom/blob/main/CONTRIBUTING.md" target="_blank" rel="noopener noreferrer" className="hover:text-accent transition-colors">Contributing</a></li>
            </ul>
          </div>
        </div>

        <div className="border-t border-white/10 pt-8 flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-faint">
          <p>
            © {new Date().getFullYear()} RavinLabs · GateLoom — Built for the Zyrelyx Global AI Hackathon.
          </p>
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1">
              <Code size={14} className="text-accent" />
              <a href={repoUrl} target="_blank" rel="noopener noreferrer" className="hover:text-accent transition-colors">
                View on GitHub
              </a>
            </span>
            <span className="text-white/10">/</span>
            <a href={issuesUrl} target="_blank" rel="noopener noreferrer" className="hover:text-accent transition-colors">
              Open issues <ExternalLink size={14} className="ml-0.5 opacity-60" />
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
