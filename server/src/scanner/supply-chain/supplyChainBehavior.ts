import type { Finding, ScannedFileInput } from '../../types.js';

export interface SupplyChainBehaviorReport {
  manifestsChecked: number;
  packagesEvaluated: number;
  sourceFilesChecked: number;
  findings: Finding[];
  summary: {
    typosquats: number;
    installScripts: number;
    untrustedSources: number;
    obfuscation: number;
    exfiltration: number;
  };
  honestScope: string;
}

const POPULAR_NPM = [
  'react', 'react-dom', 'next', 'vue', 'angular', 'express', 'fastify', 'koa', 'hono',
  'lodash', 'underscore', 'axios', 'node-fetch', 'undici', 'zod', 'joi', 'yup',
  'typescript', 'esbuild', 'vite', 'webpack', 'rollup', 'eslint', 'prettier', 'vitest',
  'chalk', 'commander', 'yargs', 'dotenv', 'debug', 'moment', 'dayjs', 'date-fns',
  'uuid', 'nanoid', 'semver', 'glob', 'minimatch', 'chokidar', 'yaml', 'js-yaml',
  'jsonwebtoken', 'bcrypt', 'bcryptjs', 'cors', 'helmet', 'morgan', 'winston', 'pino',
  'prisma', 'mongoose', 'sequelize', 'pg', 'mysql2', 'ioredis', 'redis', 'socket.io',
  'graphql', 'apollo-server', 'stripe', 'aws-sdk', 'openai', 'playwright', 'puppeteer',
  'cross-env', 'tslib', 'rxjs', 'immer', 'zustand', 'redux', 'tailwindcss', 'postcss',
];

const POPULAR_PYPI = [
  'requests', 'urllib3', 'httpx', 'aiohttp', 'flask', 'django', 'fastapi', 'uvicorn',
  'pydantic', 'sqlalchemy', 'psycopg2', 'pymongo', 'redis', 'celery', 'boto3',
  'numpy', 'pandas', 'scipy', 'matplotlib', 'scikit-learn', 'torch', 'tensorflow',
  'transformers', 'openai', 'anthropic', 'langchain', 'pillow', 'cryptography',
  'pyjwt', 'bcrypt', 'pytest', 'black', 'ruff', 'mypy', 'click', 'typer', 'pyyaml',
  'beautifulsoup4', 'lxml', 'selenium', 'playwright', 'jinja2', 'markupsafe', 'certifi',
];

const SUSPICIOUS_SCRIPT_RE =
  /\b(?:curl|wget|powershell|iex|invoke-expression|certutil|bitsadmin|bash\s+-c|sh\s+-c|python[3]?\s+-c|node\s+-e|eval\s*\(|atob\s*\(|base64\s+(?:-d|--decode)|\/dev\/tcp\/|nc\s+-e)\b/i;

const UNTRUSTED_SPEC_RE = /^(?:http:\/\/|git\+http:\/\/|ftp:\/\/|https?:\/\/\d{1,3}(?:\.\d{1,3}){3})/i;
const OBFUSCATION_RE = /(?:Buffer\.from\s*\(\s*['"][A-Za-z0-9+/=]{80,}['"]\s*,\s*['"]base64['"]\s*\)|\\x[0-9a-f]{2}(?:\\x[0-9a-f]{2}){11,}|eval\s*\(\s*(?:atob|Buffer\.from|decodeURIComponent)\s*\()/i;
const ENV_SECRET_READ_RE = /(?:process\.env\b|~\/\.ssh|\.aws\/credentials|\.env\b|os\.environ\b)/;
const OUTBOUND_NET_RE = /\b(?:fetch|axios|http\.request|https\.request|requests\.post|urllib\.request\.urlopen|socket\.connect|net\.connect)\s*\(/;

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  const curr = new Array<number>(b.length + 1);
  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j++) prev[j] = curr[j];
  }
  return prev[b.length];
}

/** Return the popular package name if `pkg` is a likely typosquat (edit distance 1–2). */
export function detectTyposquat(pkg: string, ecosystem: 'npm' | 'PyPI'): string | null {
  const clean = pkg.trim().toLowerCase();
  if (clean.length < 4 || clean.startsWith('@types/')) return null;
  const corpus = ecosystem === 'npm' ? POPULAR_NPM : POPULAR_PYPI;
  if (corpus.includes(clean)) return null;
  const maxDist = clean.length >= 6 ? 2 : 1;
  for (const target of corpus) {
    if (Math.abs(target.length - clean.length) > maxDist) continue;
    const d = levenshtein(clean, target);
    if (d >= 1 && d <= maxDist) return target;
  }
  return null;
}

/**
 * Pre-advisory supply-chain behavioral & typosquat analyzer (zero code execution).
 * Inspects package manifests (npm / PyPI) and optional source files for pre-CVE supply-chain risks.
 */
export function analyzeSupplyChainBehavior(files: ScannedFileInput[]): SupplyChainBehaviorReport {
  const findings: Finding[] = [];
  const seen = new Set<string>();
  let manifestsChecked = 0;
  let packagesEvaluated = 0;
  let sourceFilesChecked = 0;

  const summary = {
    typosquats: 0,
    installScripts: 0,
    untrustedSources: 0,
    obfuscation: 0,
    exfiltration: 0,
  };

  const addFinding = (f: Finding, bucket: keyof typeof summary) => {
    const key = `${f.ruleId}:${f.filePath}:${f.line}:${f.title}`;
    if (seen.has(key)) return;
    seen.add(key);
    summary[bucket] += 1;
    findings.push(f);
  };

  for (const file of files) {
    const p = file.path.replace(/\\/g, '/');

    // 1. npm package.json
    if (/(^|\/)package\.json$/i.test(p)) {
      manifestsChecked += 1;
      try {
        const pkg = JSON.parse(file.content) as {
          scripts?: Record<string, unknown>;
          dependencies?: Record<string, unknown>;
          devDependencies?: Record<string, unknown>;
          optionalDependencies?: Record<string, unknown>;
        };
        for (const hook of ['preinstall', 'install', 'postinstall', 'prepare']) {
          const cmd = pkg.scripts?.[hook];
          if (typeof cmd === 'string' && SUSPICIOUS_SCRIPT_RE.test(cmd)) {
            addFinding({
              id: `sc-script-${p}-${hook}`,
              ruleId: 'SC-INSTALL-SCRIPT',
              severity: /curl|wget|powershell|base64|\/dev\/tcp|eval/i.test(cmd) ? 'critical' : 'high',
              filePath: p,
              line: 1,
              snippet: `"${hook}": "${cmd.slice(0, 120)}"`,
              title: `Suspicious npm ${hook} lifecycle script`,
              description: `Lifecycle hook "${hook}" executes shell/network/encoded code automatically on install.`,
              remediationHint: 'Audit or remove the lifecycle hook; run `npm ci --ignore-scripts` in untrusted environments.',
              status: 'manual_review',
            }, 'installScripts');
          }
        }
        const allDeps: Record<string, unknown> = {
          ...(pkg.dependencies ?? {}),
          ...(pkg.devDependencies ?? {}),
          ...(pkg.optionalDependencies ?? {}),
        };
        for (const [dep, spec] of Object.entries(allDeps)) {
          packagesEvaluated += 1;
          const typo = detectTyposquat(dep, 'npm');
          if (typo) {
            addFinding({
              id: `sc-typo-npm-${dep}`,
              ruleId: 'SC-TYPOSQUAT',
              severity: 'high',
              filePath: p,
              line: 1,
              snippet: `"${dep}": "${String(spec)}"`,
              title: `Possible npm typosquat: "${dep}" (similar to "${typo}")`,
              description: `Package "${dep}" is within edit distance of popular package "${typo}".`,
              remediationHint: `Verify you intended "${dep}" and not "${typo}" before installing.`,
              status: 'manual_review',
            }, 'typosquats');
          }
          if (typeof spec === 'string' && UNTRUSTED_SPEC_RE.test(spec.trim())) {
            addFinding({
              id: `sc-src-npm-${dep}`,
              ruleId: 'SC-UNTRUSTED-SOURCE',
              severity: 'high',
              filePath: p,
              line: 1,
              snippet: `"${dep}": "${spec}"`,
              title: `Untrusted/plaintext dependency source for "${dep}"`,
              description: 'Dependency is fetched over insecure HTTP, raw IP, or unverified git+http URL.',
              remediationHint: 'Use registry versions over HTTPS with lockfile integrity hashes.',
              status: 'manual_review',
            }, 'untrustedSources');
          }
        }
      } catch {
        // Ignore invalid JSON gracefully
      }
      continue;
    }

    // 2. Python requirements.txt
    if (/(^|\/)requirements.*\.txt$/i.test(p)) {
      manifestsChecked += 1;
      const lines = file.content.split(/\r?\n/);
      for (let i = 0; i < lines.length; i++) {
        const raw = lines[i].split('#')[0].trim();
        if (!raw || raw.startsWith('-')) continue;
        if (UNTRUSTED_SPEC_RE.test(raw)) {
          addFinding({
            id: `sc-src-py-${i + 1}`,
            ruleId: 'SC-UNTRUSTED-SOURCE',
            severity: 'high',
            filePath: p,
            line: i + 1,
            snippet: raw.slice(0, 120),
            title: 'Untrusted/plaintext Python dependency URL',
            description: 'Requirement pulls code over plaintext HTTP or raw IP address.',
            remediationHint: 'Pin HTTPS PyPI packages with --require-hashes.',
            status: 'manual_review',
          }, 'untrustedSources');
          continue;
        }
        const m = raw.match(/^([A-Za-z0-9_.-]+)/);
        if (!m) continue;
        packagesEvaluated += 1;
        const typo = detectTyposquat(m[1], 'PyPI');
        if (typo) {
          addFinding({
            id: `sc-typo-py-${m[1]}`,
            ruleId: 'SC-TYPOSQUAT',
            severity: 'high',
            filePath: p,
            line: i + 1,
            snippet: raw.slice(0, 120),
            title: `Possible PyPI typosquat: "${m[1]}" (similar to "${typo}")`,
            description: `Package "${m[1]}" is within edit distance of popular package "${typo}".`,
            remediationHint: `Verify you intended "${m[1]}" and not "${typo}".`,
            status: 'manual_review',
          }, 'typosquats');
        }
      }
      continue;
    }

    // 3. Optional source-file behavioral risk (pre-advisory obfuscation & exfiltration combo)
    if (/\.(js|mjs|cjs|ts|py)$/i.test(p)) {
      sourceFilesChecked += 1;
      if (OBFUSCATION_RE.test(file.content)) {
        addFinding({
          id: `sc-obf-${p}`,
          ruleId: 'SC-OBFUSCATION',
          severity: 'high',
          filePath: p,
          line: 1,
          snippet: 'High-entropy base64/hex decode or dynamic eval payload',
          title: 'Obfuscated payload pattern detected',
          description: 'File contains encoded payload decoding or eval-obfuscation typical of pre-advisory malware.',
          remediationHint: 'Decode and inspect the payload manually before executing or shipping.',
          status: 'manual_review',
        }, 'obfuscation');
      }
      if (
        !/(test|spec|scanner\/supplyChainBehavior)/i.test(p) &&
        ENV_SECRET_READ_RE.test(file.content) &&
        OUTBOUND_NET_RE.test(file.content) &&
        /\b(?:headers|body|data)\b/.test(file.content)
      ) {
        // Only flag when suspicious secret file paths like ~/.ssh or .aws/credentials appear alongside outbound calls
        if (/~\/\.ssh|\.aws\/credentials/i.test(file.content)) {
          addFinding({
            id: `sc-exfil-${p}`,
            ruleId: 'SC-EXFIL-BEHAVIOR',
            severity: 'critical',
            filePath: p,
            line: 1,
            snippet: 'Reads local credential path (~/.ssh or .aws/credentials) + outbound network call',
            title: 'Potential credential exfiltration behavior',
            description: 'File references sensitive credential paths alongside outbound HTTP/socket calls.',
            remediationHint: 'Inspect this file immediately and verify it is authorized.',
            status: 'manual_review',
          }, 'exfiltration');
        }
      }
    }
  }

  return {
    manifestsChecked,
    packagesEvaluated,
    sourceFilesChecked,
    findings,
    summary,
    honestScope:
      'Static pre-advisory behavioral analysis (Levenshtein typosquats, lifecycle hooks, untrusted sources, obfuscation, credential-exfil combo). Does NOT download or execute third-party registry tarballs.',
  };
}
