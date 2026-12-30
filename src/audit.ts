import ts from "typescript";
import { type Config, matches, testGlobs } from "./config.js";
import type { Options } from "./engine.js";
import { snapshots } from "./git.js";
import { type AuditLanguage, languageFile, reviewLanguage } from "./language-audit.js";
import { auditMocks } from "./mock-audit.js";
import { sourceFile } from "./mutation/diff.js";

type Finding = { file: string; line: number; signal: string };
const literal = (node: ts.Node) =>
  ts.isLiteralExpression(node) ||
  node.kind === ts.SyntaxKind.TrueKeyword ||
  node.kind === ts.SyntaxKind.FalseKeyword;

// Syntactic review leads only. Never print source fragments, values or test names.
function inspect(file: string, bytes: Buffer, test: boolean) {
  if (bytes.length > 1024 * 1024) throw new Error();
  const source = ts.createSourceFile(file, bytes.toString(), ts.ScriptTarget.Latest, true);
  const findings: Finding[] = [];
  let assertions = 0;
  function note(node: ts.Node, signal: string) {
    findings.push({
      file,
      line: source.getLineAndCharacterOfPosition(node.getStart()).line + 1,
      signal,
    });
  }
  function visit(node: ts.Node) {
    if (ts.isCatchClause(node) && !node.block.statements.length) note(node, "empty-catch");
    if (ts.isCallExpression(node)) {
      const name = node.expression.getText(source);
      if (test && /^(it|describe|test)\.(skip|only|todo)$/.test(name))
        note(node, "restricted-tests");
      if (test && /^(?:process\.exit|process\.abort)$/.test(name)) note(node, "early-exit");
      const actual = node.arguments[0];
      const expected = node.arguments[1];
      if (test && /^assert\.(?:strictEqual|equal|deepEqual|deepStrictEqual)$/.test(name)) {
        assertions++;
        if (actual && expected && actual.getText(source) === expected.getText(source))
          note(node, "self-comparison");
      }
      if (test && name === "expect") {
        assertions++;
        const parent = node.parent;
        if (
          ts.isPropertyAccessExpression(parent) &&
          ts.isCallExpression(parent.parent) &&
          /^to(Be|Equal|StrictEqual)$/.test(parent.name.text) &&
          actual &&
          parent.parent.arguments[0]?.getText(source) === actual.getText(source)
        )
          note(node, "self-comparison");
      }
    }
    if (ts.isBinaryExpression(node)) {
      const op = node.operatorToken.kind;
      if (
        op === ts.SyntaxKind.EqualsToken &&
        /^process\.(?:env(?:\.|\[)|exitCode)/.test(node.left.getText(source))
      )
        note(node, "runtime-override");
      if (
        !test &&
        (op === ts.SyntaxKind.EqualsEqualsEqualsToken || op === ts.SyntaxKind.EqualsEqualsToken) &&
        (literal(node.left) || literal(node.right)) &&
        (ts.isConditionalExpression(node.parent) ||
          ts.isReturnStatement(node.parent) ||
          ts.isArrowFunction(node.parent))
      )
        note(node, "literal-answer-branch");
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  return { findings, assertions };
}

export function audit(root: string, config: Config, opts: Options, language?: AuditLanguage) {
  const pair = snapshots(root, {
    head: opts.head,
    base: opts.base,
    worktree: opts.worktree ?? false,
  });
  const mocks = language ? { findings: [], skipped: [] } : auditMocks(pair, config, opts.diff);
  const globs = config.suite && config.suite.runner !== "probe" ? config.suite.files : testGlobs;
  const findings: Finding[] = mocks.findings.map(({ file, line }) => ({
    file,
    line,
    signal: "mock-assertion",
  }));
  const skipped = new Set(mocks.skipped);
  let scanned = 0;
  for (const file of new Set([...pair.head.files.keys(), ...(pair.base?.files.keys() ?? [])])) {
    const before = pair.base?.files.get(file),
      after = pair.head.files.get(file);
    if (opts.diff && after && before?.equals(after)) continue;
    if (language) {
      if (!languageFile(language, file) || matches(file, config.exclude)) continue;
      try {
        const signals = reviewLanguage(language, file, before, after);
        for (const signal of signals) findings.push({ file, ...signal });
        if (after) scanned++;
      } catch {
        skipped.add(file);
      }
      continue;
    }
    const test = matches(file, globs);
    if (!test && !sourceFile(file, config)) continue;
    if (!after) {
      if (test) findings.push({ file, line: 1, signal: "removed-test-file" });
      continue;
    }
    try {
      const result = inspect(file, after, test);
      if (test && before && result.assertions < inspect(file, before, true).assertions)
        findings.push({ file, line: 1, signal: "fewer-assertions" });
      findings.push(...result.findings);
      scanned++;
    } catch {
      skipped.add(file);
    }
  }
  return {
    version: 1,
    ...(language ? { language } : {}),
    revision: pair.head.revision,
    tree: pair.head.tree,
    worktree: pair.worktree,
    scanned,
    findings,
    skipped: [...skipped],
    interpretation: findings.some((finding) => finding.signal === "blood-correlated-seed")
      ? "Review whether both inputs should vary independently. For small domains A and B, try seed % A and (seed / A) % B over A * B consecutive seeds. Confirm with an independent assertion."
      : "Review signals only. Confirm behavior with independent examples.",
    exitCode: skipped.size ? 2 : 0,
  };
}
