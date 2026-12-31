import type { Finding, ScannedFileInput } from '../../types.js';
import { runAstSastScan } from './astSast.js';

export interface PolyglotSastReport {
  filesScanned: number;
  languagesScanned: Record<string, number>;
  findings: Finding[];
  honestScope: string;
}

interface PolyRule {
  ruleId: string;
  lang: string;
  extRe: RegExp;
  severity: Finding['severity'];
  pattern: RegExp;
  title: string;
  description: string;
  remediationHint: string;
  commentRe: RegExp;
}

const POLY_RULES: PolyRule[] = [
  // Python
  {
    ruleId: 'POLY-PY-EVAL',
    lang: 'python',
    extRe: /\.py$/i,
    severity: 'high',
    pattern: /\b(?:eval|exec)\s*\(/,
    title: 'Dynamic code execution via eval/exec',
    description: 'Arbitrary code execution risk when input is not strictly constant.',
    remediationHint: 'Use ast.literal_eval() for safe data parsing or avoid dynamic execution.',
    commentRe: /^\s*#/,
  },
  {
    ruleId: 'POLY-PY-DESERIALIZE',
    lang: 'python',
    extRe: /\.py$/i,
    severity: 'critical',
    pattern: /\b(?:pickle\.loads?|cPickle\.loads?)\s*\(|\byaml\.load\s*\((?![^)]*SafeLoader)/,
    title: 'Unsafe deserialization (pickle / yaml.load)',
    description: 'Deserializing untrusted data via pickle or unsafe yaml.load enables RCE.',
    remediationHint: 'Use yaml.safe_load() or JSON instead of pickle.',
    commentRe: /^\s*#/,
  },
  {
    ruleId: 'POLY-PY-SHELL',
    lang: 'python',
    extRe: /\.py$/i,
    severity: 'high',
    pattern: /\bos\.system\s*\(|subprocess\.[A-Za-z_]+\s*\([^)]*shell\s*=\s*True/,
    title: 'Shell command execution with shell=True / os.system',
    description: 'Invoking a shell allows command injection if arguments contain untrusted data.',
    remediationHint: 'Pass an argument list to subprocess.run(..., shell=False).',
    commentRe: /^\s*#/,
  },
  {
    ruleId: 'POLY-PY-TLS',
    lang: 'python',
    extRe: /\.py$/i,
    severity: 'high',
    pattern: /\bverify\s*=\s*False\b/,
    title: 'TLS certificate verification disabled',
    description: 'Disabling TLS verification exposes requests to MITM attacks.',
    remediationHint: 'Remove verify=False and trust the proper CA bundle.',
    commentRe: /^\s*#/,
  },
  // Go
  {
    ruleId: 'POLY-GO-SHELL',
    lang: 'go',
    extRe: /\.go$/i,
    severity: 'high',
    pattern: /exec\.Command\s*\(\s*"(?:sh|bash|cmd)"\s*,\s*"(?:-c|\/C)"/,
    title: 'Go shell wrapper exec.Command',
    description: 'Invoking a shell interpreter risks command injection with interpolated input.',
    remediationHint: 'Call the target binary directly with separate arguments via exec.Command.',
    commentRe: /^\s*\/\//,
  },
  {
    ruleId: 'POLY-GO-TLS',
    lang: 'go',
    extRe: /\.go$/i,
    severity: 'high',
    pattern: /InsecureSkipVerify\s*:\s*true/,
    title: 'Go TLS InsecureSkipVerify enabled',
    description: 'Skipping TLS certificate verification exposes connections to MITM.',
    remediationHint: 'Remove InsecureSkipVerify: true and configure proper RootCAs.',
    commentRe: /^\s*\/\//,
  },
  {
    ruleId: 'POLY-GO-SQLI',
    lang: 'go',
    extRe: /\.go$/i,
    severity: 'high',
    pattern: /fmt\.Sprintf\s*\(\s*"(?:SELECT|INSERT|UPDATE|DELETE)\b[^"]*%s/i,
    title: 'Potential Go SQL injection via fmt.Sprintf',
    description: 'Formatting SQL statements with %s risks SQL injection.',
    remediationHint: 'Use parameterized placeholders ($1, ?) with db.Query / db.Exec.',
    commentRe: /^\s*\/\//,
  },
  // Java
  {
    ruleId: 'POLY-JAVA-EXEC',
    lang: 'java',
    extRe: /\.java$/i,
    severity: 'high',
    pattern: /Runtime\.getRuntime\(\)\.exec\s*\(/,
    title: 'Java OS command execution via Runtime.exec',
    description: 'Dynamic command strings passed to Runtime.exec risk command injection.',
    remediationHint: 'Use ProcessBuilder with explicit argument arrays and strict validation.',
    commentRe: /^\s*(?:\/\/|\*|\/\*)/,
  },
  {
    ruleId: 'POLY-JAVA-DESERIALIZE',
    lang: 'java',
    extRe: /\.java$/i,
    severity: 'critical',
    pattern: /new\s+ObjectInputStream\s*\(/,
    title: 'Potential unsafe Java deserialization (ObjectInputStream)',
    description: 'Deserializing untrusted Java streams can lead to remote code execution.',
    remediationHint: 'Use JSON/Protobuf or restrict classes via ObjectInputFilter.',
    commentRe: /^\s*(?:\/\/|\*|\/\*)/,
  },
  // Rust
  {
    ruleId: 'POLY-RS-TLS',
    lang: 'rust',
    extRe: /\.rs$/i,
    severity: 'high',
    pattern: /danger_accept_invalid_certs\s*\(\s*true\s*\)/,
    title: 'Rust TLS certificate validation disabled',
    description: 'Accepting invalid TLS certs exposes HTTP clients to MITM.',
    remediationHint: 'Remove danger_accept_invalid_certs(true) in production.',
    commentRe: /^\s*\/\//,
  },
  {
    ruleId: 'POLY-RS-SHELL',
    lang: 'rust',
    extRe: /\.rs$/i,
    severity: 'high',
    pattern: /Command::new\s*\(\s*"(?:sh|bash|cmd)"\s*\).*\.arg\s*\(\s*"(?:-c|\/C)"/,
    title: 'Rust shell wrapper Command::new',
    description: 'Passing dynamic commands through a shell risks command injection.',
    remediationHint: 'Invoke the target binary directly with .arg() entries.',
    commentRe: /^\s*\/\//,
  },
  // C / C++
  {
    ruleId: 'POLY-C-UNSAFE-FUNC',
    lang: 'c/c++',
    extRe: /\.(?:c|cc|cpp|cxx|h|hpp)$/i,
    severity: 'high',
    pattern: /\b(?:gets|strcpy|strcat|sprintf)\s*\(/,
    title: 'Unsafe C/C++ buffer function',
    description: 'Unbounded string/buffer copy functions can cause stack/heap buffer overflows.',
    remediationHint: 'Replace with bounded alternatives (fgets, strncpy, strncat, snprintf).',
    commentRe: /^\s*(?:\/\/|\*|\/\*)/,
  },
  {
    ruleId: 'POLY-C-SYSTEM',
    lang: 'c/c++',
    extRe: /\.(?:c|cc|cpp|cxx)$/i,
    severity: 'high',
    pattern: /\b(?:system|popen)\s*\(/,
    title: 'C/C++ shell execution via system/popen',
    description: 'Invoking a shell command risks command injection if input is untrusted.',
    remediationHint: 'Use execve/posix_spawn with explicit argument arrays.',
    commentRe: /^\s*(?:\/\/|\*|\/\*)/,
  },
];

function detectLanguage(path: string): string | null {
  if (/\.(ts|tsx|mts|cts|js|jsx|mjs|cjs)$/i.test(path)) return 'ts/js';
  if (/\.py$/i.test(path)) return 'python';
  if (/\.go$/i.test(path)) return 'go';
  if (/\.java$/i.test(path)) return 'java';
  if (/\.rs$/i.test(path)) return 'rust';
  if (/\.(?:c|cc|cpp|cxx|h|hpp)$/i.test(path)) return 'c/c++';
  return null;
}

/**
 * Polyglot SAST combining real TypeScript Compiler AST taint analysis (JS/TS)
 * with comment-aware security pattern analyzers for Python, Go, Java, Rust, and C/C++.
 */
export function runPolyglotSastScan(files: ScannedFileInput[]): PolyglotSastReport {
  const languagesScanned: Record<string, number> = {};
  const tsFiles: ScannedFileInput[] = [];
  const findings: Finding[] = [];
  let filesScanned = 0;

  for (const file of files) {
    const lang = detectLanguage(file.path);
    if (!lang) continue;
    filesScanned += 1;
    languagesScanned[lang] = (languagesScanned[lang] ?? 0) + 1;

    if (lang === 'ts/js') {
      tsFiles.push(file);
      continue;
    }

    const rules = POLY_RULES.filter((r) => r.extRe.test(file.path));
    if (rules.length === 0) continue;

    const lines = file.content.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      for (const rule of rules) {
        if (rule.commentRe.test(line)) continue;
        if (rule.pattern.test(line)) {
          findings.push({
            id: `${rule.ruleId.toLowerCase()}-${file.path}-${i + 1}`,
            ruleId: rule.ruleId,
            severity: rule.severity,
            filePath: file.path,
            line: i + 1,
            snippet: line.trim().slice(0, 140),
            title: rule.title,
            description: rule.description,
            remediationHint: rule.remediationHint,
            status: 'manual_review',
          });
        }
      }
    }
  }

  if (tsFiles.length > 0) {
    findings.push(...runAstSastScan(tsFiles));
  }

  return {
    filesScanned,
    languagesScanned,
    findings,
    honestScope:
      'TS/JS uses full TypeScript Compiler AST intra-procedural taint analysis; Python, Go, Java, Rust, and C/C++ use comment-aware static security rules (not inter-procedural CodeQL).',
  };
}
