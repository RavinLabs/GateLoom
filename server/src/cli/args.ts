export type CliCommand = 'scan' | 'header-scan' | 'runtime-probe' | 'image-scan' | 'sast' | 'polyglot-sast' | 'supply-chain' | 'inspect-tarball' | 'reachability' | 'rules' | 'ci-harden' | 'pr-gate' | 'tui' | 'history' | 'show' | 'export' | 'apply' | 'undo' | 'doctor' | 'login' | 'logout' | 'update' | 'serve' | 'version' | 'help';
export interface CliArgs {
  command: CliCommand;
  /** Positional arguments after the command (target path/url, scan id, ...). */
  positional: string[];
  json: boolean;
  tui: boolean;
  dryRun: boolean;
  failOn: 'critical' | 'high' | 'medium' | 'low';
  server?: string;
  token?: string;
  out?: string;
  path?: string;
  limit: number;
  help: boolean;
}
export class CliUsageError extends Error {
  readonly code = 'CLI_USAGE';
  constructor(message: string) {
    super(message);
    this.name = 'CliUsageError';
  }
}
const COMMANDS: CliCommand[] = ['scan', 'header-scan', 'runtime-probe', 'image-scan', 'sast', 'polyglot-sast', 'supply-chain', 'inspect-tarball', 'reachability', 'rules', 'ci-harden', 'pr-gate', 'tui', 'history', 'show', 'export', 'apply', 'undo', 'doctor', 'login', 'logout', 'update', 'serve', 'version', 'help'];
export const USAGE = `GateLoom CLI — Universal 8-category DevSecOps & cloud-native security verifier
Usage:
  gateloom scan <path|github-url> [--server <url>] [--json] [--tui]
  gateloom header-scan <url> [--json]      SSRF-safe HTTP/TLS security header audit (Grade A–F)
  gateloom runtime-probe <url> [--json]    Agentless runtime probe (headers + exposed paths)
  gateloom image-scan <image> [--json]     Container image OS/layer CVE scan (Trivy or static fallback)
  gateloom sast <path|github-url> [--json] TypeScript Compiler AST + taint SAST analysis
  gateloom polyglot-sast <path|github-url> [--json]  Multi-language SAST (TS/JS, Python, Go, Java, Rust, C/C++)
  gateloom supply-chain <path|github-url> [--json]   Pre-advisory typosquat, install-script & behavior analysis
  gateloom inspect-tarball <pkg> [version] [--json]  In-memory npm tarball inspection (zero execution)
  gateloom reachability <path|github-url> [--json]  AST dependency reachability for OSV-CVE findings
  gateloom pr-gate <repo> <pr#> [--dry-run] [--fail-on <sev>] [--json]  Native GitHub PR Check Run + inline annotations + sticky comment
  gateloom rules <path|github-url> [--json]      Evaluate custom .gateloom/rules.yml org policy DSL
  gateloom ci-harden <path|github-url> [--json]  CI runner egress/tampering audit & Harden-Runner generator
  gateloom [--tui]                         Interactive terminal chat (works in VS Code terminal, Windows Terminal, bash)
  gateloom history [--limit <n>] [--server <url>] [--json]
  gateloom show <scan-id> [--server <url>] [--json]
  gateloom export <diff|audit|sarif> <scan-id> -o <file> [--server <url>]
  gateloom apply <scan-id> [--path <workspace>]   Apply verified patches (hash-checked, backups kept)
  gateloom undo <scan-id> [--path <workspace>]    Restore originals from apply backups
  gateloom doctor [--json]
  gateloom login [--server <url>] [--token <tok>]  Browser GitHub OAuth login (or pass --token for CI/headless)
  gateloom logout                                 Clear saved CLI server session token
  gateloom update                                 Check, download & install latest GateLoom release
  gateloom serve [--port <n>]
  gateloom --version
Defaults: local mode runs the full pipeline in-process (no server needed).
--server connects to a running GateLoom server instead (default http://localhost:8787).
Exit codes: 0 ok · 1 scan completed with critical/high findings or runtime error · 2 usage error.
Set GATELOOM_URL to change the default server URL. Honors NO_COLOR.`;
export function parseArgs(argv: string[]): CliArgs {
  const args: CliArgs = {
    command: 'help',
    positional: [],
    json: false,
    tui: false,
    dryRun: false,
    failOn: 'high',
    limit: 20,
    help: false,
  };
  let i = 0;
  const first = argv[0];
  if (first === '--tui') {
    args.command = 'tui';
    i = 1;
    while (i < argv.length) {
      const token = argv[i];
      if (token === '--json') args.json = true;
      else if (token === '--help' || token === '-h') args.help = true;
      else if (!token.startsWith('-')) args.positional.push(token);
      else throw new CliUsageError(`Unknown flag "${token}".`);
      i++;
    }
    return args;
  }
  if (!first || first === '--help' || first === '-h' || first === 'help') {
    args.help = true;
    return args;
  }
  if (first === '--version' || first === '-v' || first === 'version') {
    args.command = 'version';
    return args;
  }
  if (!COMMANDS.includes(first as CliCommand)) {
    throw new CliUsageError(`Unknown command "${first}". Run \`gateloom --help\`.`);
  }
  args.command = first as CliCommand;
  i = 1;
  while (i < argv.length) {
    const token = argv[i];
    switch (token) {
      case '--json':
        args.json = true;
        break;
      case '--tui':
        args.tui = true;
        break;
      case '--dry-run':
        args.dryRun = true;
        break;
      case '--fail-on': {
        const raw = (argv[++i] ?? throwMissing('--fail-on')).toLowerCase();
        if (!['critical', 'high', 'medium', 'low'].includes(raw)) {
          throw new CliUsageError(`Invalid --fail-on "${raw}". Use critical, high, medium, or low.`);
        }
        args.failOn = raw as CliArgs['failOn'];
        break;
      }
      case '--help':
      case '-h':
        args.help = true;
        break;
      case '--server':
        args.server = argv[++i] ?? throwMissing('--server');
        break;
      case '--token':
        args.token = argv[++i] ?? throwMissing('--token');
        break;
      case '--port': {
        const raw = argv[++i] ?? throwMissing('--port');
        const port = Number(raw);
        if (!Number.isInteger(port) || port < 1 || port > 65535) {
          throw new CliUsageError(`Invalid --port "${raw}".`);
        }
        args.positional.push(`--port=${port}`);
        break;
      }
      case '--limit': {
        const raw = argv[++i] ?? throwMissing('--limit');
        const limit = Number(raw);
        if (!Number.isInteger(limit) || limit < 1) {
          throw new CliUsageError(`Invalid --limit "${raw}".`);
        }
        args.limit = limit;
        break;
      }
      case '--path':
        args.path = argv[++i] ?? throwMissing('--path');
        break;
      case '-o':
      case '--out':
        args.out = argv[++i] ?? throwMissing('-o');
        break;
      default:
        if (token.startsWith('--server=')) args.server = token.slice('--server='.length);
        else if (token.startsWith('--out=')) args.out = token.slice('--out='.length);
        else if (token.startsWith('--path=')) args.path = token.slice('--path='.length);
        else if (token.startsWith('-')) throw new CliUsageError(`Unknown flag "${token}".`);
        else args.positional.push(token);
        break;
    }
    i++;
  }
  return args;
}
function throwMissing(flag: string): never {
  throw new CliUsageError(`Flag ${flag} requires a value.`);
}
export function defaultServerUrl(args: CliArgs): string {
  return args.server ?? process.env.GATELOOM_URL ?? 'http://localhost:8787';
}
