import ts from 'typescript';
import type { Finding, ScannedFileInput } from '../../types.js';

const SOURCE_PROP_RE = /^(query|body|params|headers|cookies)$/;
const SQL_SINK_RE = /^(prepare|exec|query|execute)$/;
const CMD_SINK_RE = /^(exec|execSync|execFile|execFileSync)$/;
const FS_SINK_RE = /^(readFile|readFileSync|writeFile|writeFileSync|unlink|unlinkSync|rmSync)$/;
const SSRF_SINK_RE = /^(fetch|get|post|request)$/;

function isTaintedExpr(node: ts.Node, tainted: Set<string>): boolean {
  if (ts.isIdentifier(node)) return tainted.has(node.text);
  if (ts.isPropertyAccessExpression(node)) {
    const objText = node.expression.getText();
    if (/^(req|request|ctx\.request)$/i.test(objText) && SOURCE_PROP_RE.test(node.name.text)) return true;
    if (objText === 'process' && node.name.text === 'argv') return true;
    if (objText === 'window' && node.name.text === 'location') return true;
    return isTaintedExpr(node.expression, tainted);
  }
  if (ts.isElementAccessExpression(node)) {
    return isTaintedExpr(node.expression, tainted) || isTaintedExpr(node.argumentExpression, tainted);
  }
  if (ts.isTemplateExpression(node)) {
    return node.templateSpans.some((span) => isTaintedExpr(span.expression, tainted));
  }
  if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken) {
    return isTaintedExpr(node.left, tainted) || isTaintedExpr(node.right, tainted);
  }
  if (ts.isCallExpression(node)) {
    const callee = node.expression.getText();
    if (callee.endsWith('searchParams.get') || callee === 'searchParams.get') return true;
    if (ts.isPropertyAccessExpression(node.expression) && isTaintedExpr(node.expression.expression, tainted)) {
      return true;
    }
    return node.arguments.some((a) => isTaintedExpr(a, tainted));
  }
  if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isNonNullExpression(node)) {
    return isTaintedExpr(node.expression, tainted);
  }
  return false;
}

/**
 * Real TypeScript Compiler API AST + intra-procedural taint analyzer.
 * Parses JS/TS source into a real AST (never regex) so comments, strings,
 * and prose never trigger false positives.
 */
export function runAstSastScan(inputs: ScannedFileInput[]): Finding[] {
  const findings: Finding[] = [];
  for (const file of inputs) {
    if (!/\.(ts|tsx|js|jsx|mjs|cjs)$/i.test(file.path)) continue;
    const scriptKind = file.path.endsWith('.tsx')
      ? ts.ScriptKind.TSX
      : file.path.endsWith('.jsx')
        ? ts.ScriptKind.JSX
        : file.path.endsWith('.ts')
          ? ts.ScriptKind.TS
          : ts.ScriptKind.JS;
    const sf = ts.createSourceFile(file.path, file.content, ts.ScriptTarget.Latest, true, scriptKind);
    const tainted = new Set<string>();

    const lineOf = (pos: number) => sf.getLineAndCharacterOfPosition(pos).line + 1;
    const snippetOf = (node: ts.Node) => node.getText(sf).replace(/\s+/g, ' ').slice(0, 120);
    const emit = (ruleId: string, severity: Finding['severity'], node: ts.Node, title: string, description: string, remediationHint: string) => {
      const line = lineOf(node.getStart(sf));
      findings.push({
        id: `${ruleId}-${file.path.replace(/[^a-z0-9]/gi, '-')}-${line}`,
        ruleId,
        severity,
        filePath: file.path,
        line,
        snippet: snippetOf(node),
        title,
        description,
        remediationHint,
        status: 'manual_review',
      });
    };

    // Pass 1: collect intra-procedural tainted variables (2 iterations for chained assignments)
    const collectTaint = (node: ts.Node) => {
      if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
        if (isTaintedExpr(node.initializer, tainted)) tainted.add(node.name.text);
      } else if (
        ts.isBinaryExpression(node) &&
        node.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
        ts.isIdentifier(node.left) &&
        isTaintedExpr(node.right, tainted)
      ) {
        tainted.add(node.left.text);
      }
      ts.forEachChild(node, collectTaint);
    };
    collectTaint(sf);
    collectTaint(sf);

    // Pass 2: check real AST sink calls against tainted dataflow
    const visitSinks = (node: ts.Node) => {
      if (ts.isCallExpression(node)) {
        const calleeText = node.expression.getText(sf);
        const methodName = ts.isPropertyAccessExpression(node.expression)
          ? node.expression.name.text
          : ts.isIdentifier(node.expression)
            ? node.expression.text
            : '';
        const firstArg = node.arguments[0];

        if (calleeText === 'eval' || calleeText === 'Function') {
          emit(
            'AST-EVAL',
            'high',
            node,
            'Dynamic code execution in AST (eval/Function)',
            'Real AST call node executes dynamic code from a string.',
            'Replace eval()/Function() with safe structured parsing or explicit dispatch maps.',
          );
        } else if (firstArg && isTaintedExpr(firstArg, tainted)) {
          if (SQL_SINK_RE.test(methodName) && /db|sql|client|pool|conn/i.test(calleeText)) {
            emit(
              'AST-SQLI',
              'critical',
              node,
              'Tainted input flows into SQL query sink',
              'Request/external input reaches a database query call without parameterization.',
              'Use parameterized queries / prepared statements with bound `?` or `$1` placeholders.',
            );
          } else if (CMD_SINK_RE.test(methodName) && !/db|sql/i.test(calleeText)) {
            emit(
              'AST-CMDI',
              'critical',
              node,
              'Tainted input flows into shell command execution',
              'Request/external input reaches exec/execSync/execFile, enabling command injection.',
              'Use spawn/execFile with an explicit argv array and no shell, validating inputs strictly.',
            );
          } else if (FS_SINK_RE.test(methodName)) {
            emit(
              'AST-PATH-TRAVERSAL',
              'high',
              node,
              'Tainted input flows into filesystem path sink',
              'Request/external input reaches a filesystem read/write/delete call.',
              'Canonicalize with path.resolve() and verify the path stays inside an allowed base directory.',
            );
          } else if (SSRF_SINK_RE.test(methodName) && /^(fetch|http\.get|https\.get|axios\.(get|post|request))$/i.test(calleeText)) {
            emit(
              'AST-SSRF',
              'high',
              node,
              'Tainted input flows into outbound HTTP request (SSRF)',
              'Request/external input controls the target URL of an outbound fetch/HTTP call.',
              'Validate the URL against an explicit allowlist and block private/loopback/link-local IP ranges.',
            );
          }
        }
      } else if (ts.isNewExpression(node) && node.expression.getText(sf) === 'Function') {
        emit(
          'AST-EVAL',
          'high',
          node,
          'Dynamic code execution in AST (new Function)',
          'Real AST constructor node creates executable code from a string.',
          'Replace new Function() with safe structured parsing or explicit logic.',
        );
      }
      ts.forEachChild(node, visitSinks);
    };
    visitSinks(sf);
  }
  return findings;
}
