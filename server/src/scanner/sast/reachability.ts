import ts from 'typescript';
import type { Finding, ScannedFileInput } from '../../types.js';

export type ReachabilityStatus = 'reachable' | 'imported' | 'unreachable' | 'unknown';

export interface PackageImportRef {
  filePath: string;
  line: number;
  specifier: string;
  symbols: string[];
}

export interface CveReachabilityResult {
  findingId: string;
  packageName: string;
  version: string;
  ecosystem: string;
  status: ReachabilityStatus;
  directRefs: PackageImportRef[];
  reason: string;
}

export interface ReachabilityReport {
  filesAnalyzed: number;
  totalCves: number;
  reachable: number;
  imported: number;
  unreachable: number;
  unknown: number;
  importsFound: number;
  results: CveReachabilityResult[];
  honestScope: string;
}

const JS_TS_RE = /\.(ts|tsx|mts|cts|js|jsx|mjs|cjs)$/i;
const PY_RE = /\.py$/i;
const GO_RE = /\.go$/i;

/** Normalize a module specifier to its root package name (handles @scope/pkg and subpaths). */
export function normalizePackageName(specifier: string): string | null {
  const s = specifier.trim();
  if (!s || s.startsWith('.') || s.startsWith('/') || s.startsWith('node:') || s.startsWith('http://') || s.startsWith('https://')) {
    return null;
  }
  if (s.startsWith('@')) {
    const parts = s.split('/');
    return parts.length >= 2 ? `${parts[0]}/${parts[1]}` : s;
  }
  return s.split('/')[0];
}

function getLine(sf: ts.SourceFile, pos: number): number {
  return sf.getLineAndCharacterOfPosition(pos).line + 1;
}

/** Extract imports + named bindings + call-site identifiers from a JS/TS file using TypeScript's real AST. */
function extractJsTsImports(filePath: string, content: string): {
  refs: Map<string, PackageImportRef[]>;
  calledIdentifiers: Set<string>;
} {
  const refs = new Map<string, PackageImportRef[]>();
  const calledIdentifiers = new Set<string>();
  const kind = filePath.endsWith('.tsx') || filePath.endsWith('.jsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const sf = ts.createSourceFile(filePath, content, ts.ScriptTarget.Latest, true, kind);

  const pushRef = (spec: string, pos: number, symbols: string[]) => {
    const pkg = normalizePackageName(spec);
    if (!pkg) return;
    const list = refs.get(pkg) ?? [];
    list.push({ filePath, line: getLine(sf, pos), specifier: spec, symbols });
    refs.set(pkg, list);
  };

  const visit = (node: ts.Node) => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      const symbols: string[] = [];
      const clause = node.importClause;
      if (clause?.name) symbols.push(clause.name.text);
      if (clause?.namedBindings) {
        if (ts.isNamespaceImport(clause.namedBindings)) {
          symbols.push(clause.namedBindings.name.text);
        } else if (ts.isNamedImports(clause.namedBindings)) {
          for (const el of clause.namedBindings.elements) symbols.push(el.name.text);
        }
      }
      pushRef(node.moduleSpecifier.text, node.getStart(sf), symbols);
    } else if (ts.isExportDeclaration(node) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
      pushRef(node.moduleSpecifier.text, node.getStart(sf), []);
    } else if (ts.isCallExpression(node)) {
      const expr = node.expression;
      // require('pkg') or import('pkg')
      if (
        (ts.isIdentifier(expr) && expr.text === 'require') ||
        expr.kind === ts.SyntaxKind.ImportKeyword
      ) {
        const arg0 = node.arguments[0];
        if (arg0 && ts.isStringLiteral(arg0)) {
          pushRef(arg0.text, node.getStart(sf), []);
        }
      }
      // Track called identifiers & root object of member calls (e.g. z.object() -> "z")
      if (ts.isIdentifier(expr)) {
        calledIdentifiers.add(expr.text);
      } else if (ts.isPropertyAccessExpression(expr)) {
        calledIdentifiers.add(expr.name.text);
        if (ts.isIdentifier(expr.expression)) calledIdentifiers.add(expr.expression.text);
      }
    }
    ts.forEachChild(node, visit);
  };

  visit(sf);
  return { refs, calledIdentifiers };
}

/** Extract Python imports (`import pkg`, `from pkg import sym`). */
function extractPythonImports(filePath: string, content: string): {
  refs: Map<string, PackageImportRef[]>;
  calledIdentifiers: Set<string>;
} {
  const refs = new Map<string, PackageImportRef[]>();
  const calledIdentifiers = new Set<string>();
  const lines = content.split(/\r?\n/);
  for (let idx = 0; idx < lines.length; idx++) {
    const line = lines[idx];
    const fromMatch = line.match(/^\s*from\s+([A-Za-z0-9_]+)(?:\.[A-Za-z0-9_]+)*\s+import\s+(.+)/);
    if (fromMatch) {
      const pkg = fromMatch[1].toLowerCase();
      const symbols = fromMatch[2].split(',').map((s) => s.trim().split(/\s+as\s+/)[0]).filter(Boolean);
      const list = refs.get(pkg) ?? [];
      list.push({ filePath, line: idx + 1, specifier: fromMatch[1], symbols });
      refs.set(pkg, list);
      continue;
    }
    const impMatch = line.match(/^\s*import\s+([A-Za-z0-9_]+)(?:\s+as\s+([A-Za-z0-9_]+))?/);
    if (impMatch) {
      const pkg = impMatch[1].toLowerCase();
      const alias = impMatch[2] || impMatch[1];
      const list = refs.get(pkg) ?? [];
      list.push({ filePath, line: idx + 1, specifier: impMatch[1], symbols: [alias] });
      refs.set(pkg, list);
    }
  }
  const callRe = /\b([A-Za-z_][A-Za-z0-9_]*)\s*(?:\(|\.)/g;
  let m: RegExpExecArray | null;
  while ((m = callRe.exec(content)) !== null) calledIdentifiers.add(m[1]);
  return { refs, calledIdentifiers };
}

/** Extract Go import strings (`"github.com/org/mod"`). */
function extractGoImports(filePath: string, content: string): {
  refs: Map<string, PackageImportRef[]>;
  calledIdentifiers: Set<string>;
} {
  const refs = new Map<string, PackageImportRef[]>();
  const calledIdentifiers = new Set<string>();
  const lines = content.split(/\r?\n/);
  let inBlock = false;
  for (let idx = 0; idx < lines.length; idx++) {
    const line = lines[idx].trim();
    if (line.startsWith('import (')) {
      inBlock = true;
      continue;
    }
    if (inBlock && line === ')') {
      inBlock = false;
      continue;
    }
    const m = (inBlock || line.startsWith('import ')) ? line.match(/"([^"]+)"/) : null;
    if (m) {
      const spec = m[1];
      const base = spec.split('/').pop() ?? spec;
      const list = refs.get(spec.toLowerCase()) ?? [];
      list.push({ filePath, line: idx + 1, specifier: spec, symbols: [base] });
      refs.set(spec.toLowerCase(), list);
    }
  }
  return { refs, calledIdentifiers };
}

/**
 * Analyze whether OSV-CVE findings are actually imported and called inside the scanned source files.
 * Honest scope: intra-repo direct import & call-site reachability — never falsely marks CVEs unreachable
 * when zero source files are available to analyze.
 */
export function analyzeDependencyReachability(
  sourceFiles: ScannedFileInput[],
  findings: Finding[],
): ReachabilityReport {
  const analyzable = sourceFiles.filter((f) => JS_TS_RE.test(f.path) || PY_RE.test(f.path) || GO_RE.test(f.path));
  const cves = findings.filter((f) => f.ruleId === 'OSV-CVE' && f.meta?.package);

  const allRefs = new Map<string, PackageImportRef[]>();
  const fileCalls = new Map<string, Set<string>>();
  let importsFound = 0;

  for (const file of analyzable) {
    const extracted = JS_TS_RE.test(file.path)
      ? extractJsTsImports(file.path, file.content)
      : PY_RE.test(file.path)
        ? extractPythonImports(file.path, file.content)
        : extractGoImports(file.path, file.content);
    fileCalls.set(file.path, extracted.calledIdentifiers);
    for (const [pkg, list] of extracted.refs) {
      importsFound += list.length;
      const merged = allRefs.get(pkg) ?? [];
      merged.push(...list);
      allRefs.set(pkg, merged);
    }
  }

  const results: CveReachabilityResult[] = [];
  let reachable = 0;
  let imported = 0;
  let unreachable = 0;
  let unknown = 0;

  for (const f of cves) {
    const pkgName = String(f.meta?.package ?? '').trim();
    const version = String(f.meta?.version ?? 'unknown');
    const ecosystem = String(f.meta?.ecosystem ?? 'unknown');

    if (analyzable.length === 0) {
      unknown += 1;
      results.push({
        findingId: f.id,
        packageName: pkgName,
        version,
        ecosystem,
        status: 'unknown',
        directRefs: [],
        reason: 'No JS/TS/Python/Go source files were available to verify reachability.',
      });
      continue;
    }

    const key = ecosystem === 'PyPI' || ecosystem === 'Go' ? pkgName.toLowerCase() : pkgName;
    const refs = allRefs.get(key) ?? [];

    if (refs.length === 0) {
      unreachable += 1;
      results.push({
        findingId: f.id,
        packageName: pkgName,
        version,
        ecosystem,
        status: 'unreachable',
        directRefs: [],
        reason: `No direct import of "${pkgName}" found across ${analyzable.length} analyzed source file(s). May still be used transitively at runtime.`,
      });
      continue;
    }

    const hasCall = refs.some((ref) => {
      const calls = fileCalls.get(ref.filePath);
      if (!calls) return false;
      if (ref.symbols.length === 0) return false;
      return ref.symbols.some((sym) => calls.has(sym));
    });

    if (hasCall) {
      reachable += 1;
      const first = refs[0];
      results.push({
        findingId: f.id,
        packageName: pkgName,
        version,
        ecosystem,
        status: 'reachable',
        directRefs: refs.slice(0, 10),
        reason: `Directly imported and called in ${first.filePath}:${first.line} (${refs.length} import site(s)).`,
      });
    } else {
      imported += 1;
      const first = refs[0];
      results.push({
        findingId: f.id,
        packageName: pkgName,
        version,
        ecosystem,
        status: 'imported',
        directRefs: refs.slice(0, 10),
        reason: `Imported in ${first.filePath}:${first.line} (${refs.length} import site(s)); direct call site not confirmed statically.`,
      });
    }
  }

  return {
    filesAnalyzed: analyzable.length,
    totalCves: cves.length,
    reachable,
    imported,
    unreachable,
    unknown,
    importsFound,
    results,
    honestScope:
      'Direct AST/import reachability across analyzed JS/TS/Python/Go files. Transitive runtime calls inside third-party dependencies are noted honestly and never silently suppressed.',
  };
}
