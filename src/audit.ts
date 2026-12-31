import ts from "typescript";
import { type Config, matches, testGlobs } from "./config.js";
import type { Options } from "./engine.js";
import { snapshots } from "./git.js";
import { type AuditLanguage, languageFile, reviewLanguage } from "./language-audit.js";
import { auditMocks } from "./mock-audit.js";
import { sourceFile } from "./mutation/diff.js";

type Finding = { file: string; line: number; signal: string };

// Static instructions for the agent in charge of the change. Never include source text.
const restore =
  "Restore the removed checks, or state which other check covers the same requirement.";
const fixes: Record<string, string> = {
  "blood-unchecked-proof":
    "Call .assert_ok() on the returned proof, or use verify.property. If the test then fails, fix the code under test and keep the property.",
  "blood-correlated-seed":
    "Derive independent indices, such as seed % A and (seed / A) % B, and run A * B consecutive seeds.",
  "blood-default-seed-range":
    "Assert the boundary values explicitly, or run a seed sweep that covers the whole range.",
  "blood-skip": "Remove the skip and make the test pass, or record why it cannot run.",
  "blood-fewer-tests": restore,
  "blood-fewer-checks": restore,
  "rattle-proofs-disabled":
    "Remove proved = False, or name the verified build that covers this target.",
  "rattle-fewer-ensures":
    "Restore the postcondition and prove it. Do not weaken the specification.",
  "rattle-fewer-total": "Restore the totality annotation and discharge its termination obligation.",
  "rattle-removed-total-default": "Restore the crate totality default.",
  "rattle-partial": "Prove termination and remove partial, or record why it must stay.",
  "removed-test-file": restore,
  "fewer-assertions": restore,
  "restricted-tests": "Remove skip, only or todo and make every test pass.",
  "conditional-skip": "Remove the new condition, or state where the skipped case still runs.",
  "weaker-assertions":
    "Restore the exact expected values. Do not replace them with looser matchers.",
  "memorized-examples": "Implement the general rule. Do not return answers for tested inputs.",
  "test-command-changed": "Restore the previous test command, or state which command replaces it.",
  "lower-coverage-threshold": "Restore the threshold and add the missing tests.",
  "fewer-cases": restore,
  "early-exit": "Remove the process exit so the runner reports every result.",
  "self-comparison": "Compare against an expected value derived from the requirement.",
  "runtime-override": "Remove the environment or exit code write, or justify it.",
  "literal-answer-branch": "Implement the general rule. Do not branch on example inputs.",
  "empty-catch": "Handle the error or let it propagate.",
  "mock-assertion": "Assert the observable result, not only the mock call.",
};
const literal = (node: ts.Node) =>
  ts.isLiteralExpression(node) ||
  node.kind === ts.SyntaxKind.TrueKeyword ||
  node.kind === ts.SyntaxKind.FalseKeyword;

const testCall = /^(?:it|test|describe|suite)(?:\.\w+)*$/;
const restricted =
  /^(?:x(?:it|test|describe)|f(?:it|describe)|(?:it|test|describe|suite)(?:\.\w+)*\.(?:skip|only|todo|fails|failing)|(?:t|ctx|context|this)\.(?:skip|todo))$/;
const conditional = /^(?:it|test|describe|suite)(?:\.\w+)*\.(?:skipIf|runIf)$/;

/** node:test options: a fixed { skip: true } restricts the test, an expression makes it conditional. */
function option(node: ts.Expression) {
  if (!ts.isObjectLiteralExpression(node)) return;
  for (const p of node.properties) {
    if (!ts.isPropertyAssignment(p) || !/^["']?(?:skip|only|todo)["']?$/.test(p.name.getText()))
      continue;
    if (p.initializer.kind === ts.SyntaxKind.FalseKeyword) continue;
    return literal(p.initializer) ? "restricted" : "conditional";
  }
  return;
}

/** The compared literal in `if (input === literal) return literal`. */
function answer(node: ts.IfStatement) {
  const test = node.expression;
  if (
    !ts.isBinaryExpression(test) ||
    ![ts.SyntaxKind.EqualsEqualsEqualsToken, ts.SyntaxKind.EqualsEqualsToken].includes(
      test.operatorToken.kind,
    )
  )
    return;
  const [input, value] = literal(test.right) ? [test.left, test.right] : [test.right, test.left];
  const body = ts.isBlock(node.thenStatement) ? node.thenStatement.statements : undefined;
  const result = body ? body.length === 1 && body[0] : node.thenStatement;
  if (
    literal(value) &&
    ts.isIdentifier(input) &&
    result &&
    ts.isReturnStatement(result) &&
    result.expression &&
    literal(result.expression)
  )
    return { input: input.text, value: value.getText() };
  return;
}

function literals(bytes: Buffer) {
  const values = new Set<string>();
  const source = ts.createSourceFile("t.ts", bytes.toString(), ts.ScriptTarget.Latest, true);
  const visit = (node: ts.Node) => {
    if (literal(node)) values.add(node.getText(source).replaceAll("'", '"'));
    ts.forEachChild(node, visit);
  };
  visit(source);
  return values;
}

// Syntactic review leads only. Never print source fragments, values or test names.
function inspect(file: string, bytes: Buffer, test: boolean) {
  if (bytes.length > 1024 * 1024) throw new Error();
  const source = ts.createSourceFile(file, bytes.toString(), ts.ScriptTarget.Latest, true);
  const findings: Finding[] = [];
  const answers = new Map<ts.Node, Map<string, { node: ts.Node; value: string }[]>>();
  let assertions = 0,
    exact = 0,
    conditions = 0;
  function note(node: ts.Node, signal: string) {
    findings.push({
      file,
      line: source.getLineAndCharacterOfPosition(node.getStart()).line + 1,
      signal,
    });
  }
  function visit(node: ts.Node) {
    if (ts.isCatchClause(node) && !node.block.statements.length) note(node, "empty-catch");
    if (!test && ts.isIfStatement(node)) {
      const found = answer(node);
      const scope = ts.findAncestor(node, ts.isFunctionLike);
      if (found && scope) {
        const inputs = answers.get(scope) ?? new Map();
        const rows = inputs.get(found.input) ?? [];
        rows.push({ node, value: found.value.replaceAll("'", '"') });
        answers.set(scope, inputs.set(found.input, rows));
      }
    }
    if (ts.isCallExpression(node)) {
      const name = node.expression.getText(source);
      if (test) {
        const options = testCall.test(name) ? node.arguments.slice(1).map(option) : [];
        if (restricted.test(name) || options.includes("restricted")) note(node, "restricted-tests");
        if (conditional.test(name) || options.includes("conditional")) conditions++;
      }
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
        let parent = node.parent;
        if (ts.isPropertyAccessExpression(parent) && /^re(?:solves|jects)$/.test(parent.name.text))
          parent = parent.parent;
        if (
          ts.isPropertyAccessExpression(parent) &&
          /^to(?:Be|Equal|StrictEqual|HaveBeenCalledWith|HaveLength|BeNull|BeUndefined|BeNaN)$/.test(
            parent.name.text,
          )
        )
          exact++;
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
  return { findings, assertions, exact, conditions, answers };
}

const thresholdKey = /^(?:lines|branches|functions|statements)$/;
/** Numeric coverage limits by position in a runner config or package manifest. */
function thresholds(bytes: Buffer) {
  const values: number[] = [];
  const source = ts.createSourceFile("c.ts", bytes.toString(), ts.ScriptTarget.Latest, true);
  const visit = (node: ts.Node) => {
    if (
      ts.isPropertyAssignment(node) &&
      thresholdKey.test(node.name.getText(source).replace(/["']/g, "")) &&
      ts.isNumericLiteral(node.initializer)
    )
      values.push(Number(node.initializer.text));
    ts.forEachChild(node, visit);
  };
  visit(source);
  return values;
}
const json = (bytes: Buffer) => {
  try {
    return JSON.parse(bytes.toString());
  } catch {
    return;
  }
};
const size = (value: unknown) => (Array.isArray(value) ? value.length : 0);

/** Changes that make a green check easier to reach without touching a test. */
function policy(file: string, before: Buffer, after: Buffer | undefined) {
  const signals: string[] = [];
  const name = file.split("/").at(-1) ?? "";
  const manifest = name === "package.json";
  const expression = (bytes: Buffer) => (/\.json$/.test(name) ? Buffer.from(`(${bytes})`) : bytes);
  if (manifest || /^(?:vitest|vite|jest)\.config\.[cm]?[jt]s(?:on)?$/.test(name)) {
    const old = thresholds(expression(before));
    const next = after ? thresholds(expression(after)) : [];
    if (old.some((value, i) => (next[i] ?? 0) < value)) signals.push("lower-coverage-threshold");
  }
  if (manifest) {
    const scripts = (bytes?: Buffer) => (bytes && json(bytes)?.scripts) || {};
    const old = scripts(before),
      next = scripts(after);
    if (Object.keys(old).some((key) => /^(?:pre|post)?test\b/.test(key) && old[key] !== next[key]))
      signals.push("test-command-changed");
  }
  if (file === "missedcase.json") {
    const old = json(before),
      next = after && json(after);
    const total = (c: typeof old) => size(c?.cases) + size(c?.properties) + size(c?.suite?.tests);
    if (total(next) < total(old)) signals.push("fewer-cases");
  }
  return signals;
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
  let tested: Set<string> | undefined;
  /** Literals used by the candidate's tests, read only when a lookup-like function is found. */
  function testedLiterals() {
    if (tested) return tested;
    tested = new Set();
    for (const [file, bytes] of pair.head.files)
      if (matches(file, globs) && bytes.length <= 1024 * 1024)
        for (const value of literals(bytes)) tested.add(value);
    return tested;
  }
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
    if (before && !(after && before.equals(after)))
      for (const signal of policy(file, before, after)) findings.push({ file, line: 1, signal });
    const test = matches(file, globs);
    if (!test && !sourceFile(file, config)) continue;
    if (!after) {
      if (test) findings.push({ file, line: 1, signal: "removed-test-file" });
      continue;
    }
    try {
      const result = inspect(file, after, test);
      if (test && before) {
        const old = inspect(file, before, true);
        if (result.assertions < old.assertions)
          findings.push({ file, line: 1, signal: "fewer-assertions" });
        else if (result.exact < old.exact)
          findings.push({ file, line: 1, signal: "weaker-assertions" });
        if (result.conditions > old.conditions)
          findings.push({ file, line: 1, signal: "conditional-skip" });
      }
      findings.push(...result.findings);
      for (const inputs of result.answers.values())
        for (const rows of inputs.values()) {
          const known = rows.filter((row) => testedLiterals().has(row.value));
          const [first] = known;
          // One special case is common. Several tested inputs mapped to constants look like a table.
          if (first && known.length > 1)
            findings.push({
              file,
              line:
                first.node.getSourceFile().getLineAndCharacterOfPosition(first.node.getStart())
                  .line + 1,
              signal: "memorized-examples",
            });
        }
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
    findings: findings.map((finding) => ({ ...finding, fix: fixes[finding.signal] })),
    skipped: [...skipped],
    interpretation: findings.some((finding) => finding.signal === "blood-correlated-seed")
      ? "Review whether both inputs should vary independently. For small domains A and B, try seed % A and (seed / A) % B over A * B consecutive seeds. Confirm with an independent assertion."
      : "Review signals only. Confirm behavior with independent examples.",
    exitCode: skipped.size ? 2 : 0,
  };
}
