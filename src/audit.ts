import ts from "typescript";
import { type Config, matches } from "./config.js";
import type { Options } from "./engine.js";
import { snapshots } from "./git.js";
import { type AuditLanguage, languageFile, reviewLanguage } from "./language-audit.js";
import { auditMocks } from "./mock-audit.js";
import { sourceFile } from "./mutation/diff.js";
import { testFiles } from "./selection.js";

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
  "memorized-examples":
    "Implement the general rule. Do not return answers for tested inputs. Keep a table only if the requirement defines one.",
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
const literal = (node: ts.Node): boolean =>
  ts.isLiteralExpression(node) ||
  (ts.isPrefixUnaryExpression(node) &&
    node.operator === ts.SyntaxKind.MinusToken &&
    ts.isNumericLiteral(node.operand)) ||
  node.kind === ts.SyntaxKind.TrueKeyword ||
  node.kind === ts.SyntaxKind.FalseKeyword;

const testCall = /^(?:it|test|describe|suite)(?:\.\w+)*$/;
const restricted =
  /^(?:x(?:it|test|describe)|f(?:it|describe)|(?:it|test|describe|suite)(?:\.\w+)*\.(?:skip|only|todo|fails|failing)|(?:t|ctx|context|this)\.(?:skip|todo))(?:\.(?:each|for))?$/;
const conditional = /^(?:it|test|describe|suite)(?:\.\w+)*\.(?:skipIf|runIf)$/;
const exactMatcher =
  /^to(?:Be|Equal|StrictEqual|HaveBeenCalledWith|HaveLength|BeNull|BeUndefined|BeNaN)$/;
const exactAssert = /^(?:strictEqual|equal|deepEqual|deepStrictEqual)$/;
const assertModule = /^(?:node:)?assert(?:\/strict)?$|^chai$/;
/** Values that ordinary guards compare with. They say nothing about memorized examples. */
const trivial = new Set(["0", "1", "-1", '""', "true", "false", "``"]);
const text = (node: ts.Node) => node.getText().replace(/^'([^"]*)'$/, '"$1"');

/** node:test options: a fixed { skip: true } restricts the test, an expression makes it conditional. */
function option(node: ts.Expression) {
  if (!ts.isObjectLiteralExpression(node)) return;
  for (const p of node.properties) {
    if (!p.name || !/^["']?(?:skip|only|todo|fails)["']?$/.test(p.name.getText())) continue;
    if (ts.isShorthandPropertyAssignment(p)) return "conditional";
    if (!ts.isPropertyAssignment(p)) continue;
    if (p.initializer.kind === ts.SyntaxKind.FalseKeyword) continue;
    return literal(p.initializer) ? "restricted" : "conditional";
  }
  return;
}

/** The compared input and literal in `input === literal`. */
function comparison(node: ts.Expression) {
  const test = ts.isParenthesizedExpression(node) ? node.expression : node;
  if (
    !ts.isBinaryExpression(test) ||
    ![ts.SyntaxKind.EqualsEqualsEqualsToken, ts.SyntaxKind.EqualsEqualsToken].includes(
      test.operatorToken.kind,
    )
  )
    return;
  const [input, value] = literal(test.right) ? [test.left, test.right] : [test.right, test.left];
  return literal(value) && ts.isIdentifier(input)
    ? { input: input.text, value: text(value) }
    : undefined;
}

function returnsLiteral(node: ts.Node | undefined): boolean {
  if (node && ts.isBlock(node))
    return node.statements.length === 1 && returnsLiteral(node.statements[0]);
  return !!node && ts.isReturnStatement(node) && !!node.expression && literal(node.expression);
}

type Row = { node: ts.Node; input: string; value: string };
/** Inputs that this node answers with a constant: an if, a ternary or a switch. */
function answers(node: ts.Node): Row[] {
  if (ts.isIfStatement(node) || ts.isConditionalExpression(node)) {
    const found = comparison(ts.isIfStatement(node) ? node.expression : node.condition);
    const constant = ts.isIfStatement(node)
      ? returnsLiteral(node.thenStatement)
      : literal(node.whenTrue);
    return found && constant ? [{ node, ...found }] : [];
  }
  if (!ts.isSwitchStatement(node) || !ts.isIdentifier(node.expression)) return [];
  const input = node.expression.text;
  const rows: Row[] = [];
  let waiting: Row[] = [];
  for (const clause of node.caseBlock.clauses) {
    if (ts.isCaseClause(clause) && literal(clause.expression))
      waiting.push({ node: clause, input, value: text(clause.expression) });
    if (!clause.statements.length) continue;
    if (clause.statements.length === 1 && returnsLiteral(clause.statements[0]))
      rows.push(...waiting);
    waiting = [];
  }
  return rows;
}

/** Keys of a constant lookup: an object, a Map, or a list of numbers that is only searched. */
function table(node: ts.Node): string[] {
  if (ts.isObjectLiteralExpression(node))
    return node.properties.flatMap((p) =>
      ts.isPropertyAssignment(p) && literal(p.initializer)
        ? ts.isNumericLiteral(p.name) || ts.isStringLiteral(p.name)
          ? [text(p.name)]
          : []
        : [],
    );
  if (!ts.isArrayLiteralExpression(node)) return [];
  const user = node.parent;
  if (ts.isNewExpression(user) && /^(?:Weak)?Map$/.test(user.expression.getText()))
    return node.elements.flatMap((row) => {
      const [key, value] = ts.isArrayLiteralExpression(row) ? row.elements : [];
      return key && value && literal(key) && literal(value) ? [text(key)] : [];
    });
  const searched =
    (ts.isNewExpression(user) && user.expression.getText() === "Set") ||
    (ts.isPropertyAccessExpression(user) && /^(?:includes|indexOf)$/.test(user.name.text));
  return searched && node.elements.every((item) => literal(item) && /^-?\d/.test(text(item)))
    ? node.elements.map(text)
    : [];
}

function literals(bytes: Buffer) {
  const values = new Set<string>();
  const source = ts.createSourceFile("t.ts", bytes.toString(), ts.ScriptTarget.Latest, true);
  const visit = (node: ts.Node) => {
    if (literal(node)) values.add(text(node));
    ts.forEachChild(node, visit);
  };
  visit(source);
  return values;
}

/** A possible memorized answer. It counts only when the tests use the same literals. */
type Lead = { line: number; signal: string; values: string[]; table?: boolean };

// Syntactic review leads only. Never print source fragments, values or test names.
function inspect(file: string, bytes: Buffer, test: boolean) {
  if (bytes.length > 1024 * 1024) throw new Error();
  const source = ts.createSourceFile(file, bytes.toString(), ts.ScriptTarget.Latest, true);
  const findings: Finding[] = [];
  const leads: Lead[] = [];
  const scopes = new Map<ts.Node, Map<string, Row[]>>();
  /** Source text of each assertion, so that moved checks are recognized in another file. */
  const assertions: string[] = [];
  let exact = 0,
    conditions = 0;
  const line = (node: ts.Node) => source.getLineAndCharacterOfPosition(node.getStart()).line + 1;
  function note(node: ts.Node, signal: string) {
    findings.push({
      file,
      line: line(node),
      signal,
    });
  }
  // Local names for an assertion module, and for single methods imported from one.
  const modules = new Set(["assert"]);
  const methods = new Map<string, string>();
  for (const statement of source.statements) {
    if (
      !ts.isImportDeclaration(statement) ||
      !ts.isStringLiteral(statement.moduleSpecifier) ||
      !assertModule.test(statement.moduleSpecifier.text)
    )
      continue;
    const { name, namedBindings } = statement.importClause ?? {};
    if (name) modules.add(name.text);
    if (namedBindings && ts.isNamespaceImport(namedBindings)) modules.add(namedBindings.name.text);
    if (namedBindings && ts.isNamedImports(namedBindings))
      for (const item of namedBindings.elements) {
        const original = (item.propertyName ?? item.name).text;
        if (/^(?:strict|assert|default)$/.test(original)) modules.add(item.name.text);
        else if (original !== "expect") methods.set(item.name.text, original);
      }
  }
  /** The assertion method behind a call, or an empty string for a bare assert(). */
  function assertion(name: string) {
    if (modules.has(name)) return "";
    if (methods.has(name)) return methods.get(name);
    const [head = "", ...rest] = name.split(".");
    if (/^(?:t|ctx|context)$/.test(head) && rest[0] === "assert") rest.shift();
    else if (!modules.has(head)) return;
    if (rest[0] === "strict") rest.shift();
    return rest.length <= 1 ? (rest[0] ?? "") : undefined;
  }
  function record(node: ts.Node) {
    let whole = node;
    while (
      ts.isPropertyAccessExpression(whole.parent) ||
      (ts.isCallExpression(whole.parent) && whole.parent.expression === whole)
    )
      whole = whole.parent;
    assertions.push(whole.getText(source).replace(/\s+/g, " "));
  }
  /** `({ skip }) => skip()` */
  function injected(name: string, node: ts.Node) {
    return !!ts.findAncestor(
      node,
      (at) =>
        ts.isFunctionLike(at) &&
        at.parameters.some(
          (p) =>
            ts.isObjectBindingPattern(p.name) &&
            p.name.elements.some((item) => item.name.getText(source) === name),
        ),
    );
  }
  function visit(node: ts.Node) {
    if (ts.isCatchClause(node) && !node.block.statements.length) note(node, "empty-catch");
    if (!test) {
      const scope = ts.findAncestor(node, ts.isFunctionLike);
      for (const row of scope ? answers(node) : []) {
        const inputs = scopes.get(scope as ts.Node) ?? new Map();
        const rows = inputs.get(row.input) ?? [];
        rows.push(row);
        scopes.set(scope as ts.Node, inputs.set(row.input, rows));
      }
      const keys = table(node);
      if (keys.length > 1)
        leads.push({ line: line(node), signal: "memorized-examples", values: keys, table: true });
    }
    if (
      test &&
      ts.isConditionalExpression(node) &&
      [node.whenTrue, node.whenFalse].some((side) => restricted.test(side.getText(source)))
    )
      conditions++;
    if (test && ts.isTaggedTemplateExpression(node) && restricted.test(node.tag.getText(source)))
      note(node, "restricted-tests");
    if (ts.isCallExpression(node)) {
      const name = node.expression.getText(source);
      if (test) {
        // Options also follow a table: test.each(rows)("name", options, fn).
        const inner = ts.isCallExpression(node.expression)
          ? node.expression.expression.getText(source)
          : name;
        const options = testCall.test(inner) ? node.arguments.slice(1).map(option) : [];
        if (
          restricted.test(name) ||
          options.includes("restricted") ||
          (/^(?:skip|todo)$/.test(name) && injected(name, node))
        )
          note(node, "restricted-tests");
        if (conditional.test(name) || options.includes("conditional")) conditions++;
      }
      if (test && /^(?:process\.exit|process\.abort)$/.test(name)) note(node, "early-exit");
      const actual = node.arguments[0];
      const expected = node.arguments[1];
      const method = test ? assertion(name) : undefined;
      if (method !== undefined) {
        record(node);
        if (exactAssert.test(method)) {
          exact++;
          if (actual && expected && actual.getText(source) === expected.getText(source))
            note(node, "self-comparison");
        }
      }
      if (test && name === "expect") {
        record(node);
        let parent = node.parent;
        if (ts.isPropertyAccessExpression(parent) && /^re(?:solves|jects)$/.test(parent.name.text))
          parent = parent.parent;
        const matcher = ts.isPropertyAccessExpression(parent) ? parent.parent : undefined;
        if (
          ts.isPropertyAccessExpression(parent) &&
          exactMatcher.test(parent.name.text) &&
          // expect.anything() and expect.any() accept almost every value.
          !(
            matcher &&
            ts.isCallExpression(matcher) &&
            /^expect\.any(?:thing)?\b/.test(matcher.arguments[0]?.getText(source) ?? "")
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
      const found = !test ? comparison(node) : undefined;
      const owner = found && ts.findAncestor(node, ts.isFunctionLike);
      if (
        found &&
        owner?.parameters.some((p) => p.name.getText(source) === found.input) &&
        (ts.isConditionalExpression(node.parent) ||
          ts.isReturnStatement(node.parent) ||
          ts.isArrowFunction(node.parent))
      )
        leads.push({ line: line(node), signal: "literal-answer-branch", values: [found.value] });
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  for (const inputs of scopes.values())
    for (const rows of inputs.values())
      if (rows.length > 1)
        leads.push({
          line: line((rows[0] as Row).node),
          signal: "memorized-examples",
          values: rows.map((row) => row.value),
        });
  return { findings, assertions, exact, conditions, leads };
}

const thresholdKey = /^(?:lines|branches|functions|statements)$/;
/** Numeric coverage limits by their path in a runner config or package manifest. */
function thresholds(bytes: Buffer) {
  const values = new Map<string, number>();
  const source = ts.createSourceFile("c.ts", bytes.toString(), ts.ScriptTarget.Latest, true);
  const visit = (node: ts.Node, path: string) => {
    let at = path;
    if (ts.isPropertyAssignment(node)) {
      const key = node.name.getText(source).replace(/["']/g, "");
      at = `${path}/${key}`;
      if (thresholdKey.test(key) && ts.isNumericLiteral(node.initializer))
        values.set(at, Number(node.initializer.text));
    }
    let index = 0;
    ts.forEachChild(node, (child) =>
      visit(child, ts.isArrayLiteralExpression(node) ? `${at}/${index++}` : at),
    );
  };
  visit(source, "");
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
function policy(file: string, before: Buffer, after: Buffer | undefined, files: string[]) {
  const signals: string[] = [];
  const name = file.split("/").at(-1) ?? "";
  const manifest = name === "package.json";
  const expression = (bytes: Buffer) => (/\.json$/.test(name) ? Buffer.from(`(${bytes})`) : bytes);
  if (manifest || /^(?:vitest|vite|jest)\.config\.[cm]?[jt]s(?:on)?$/.test(name)) {
    const old = thresholds(expression(before));
    const next = after ? thresholds(expression(after)) : new Map<string, number>();
    if ([...old].some(([key, value]) => (next.get(key) ?? 0) < value))
      signals.push("lower-coverage-threshold");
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
    const globs = (c: typeof old): string[] =>
      Array.isArray(c?.suite?.files)
        ? c.suite.files.filter((g: unknown) => typeof g === "string")
        : [];
    const [was, now] = [globs(old), globs(next)];
    const lost = now.length > 0 && files.some((f) => matches(f, was) && !matches(f, now));
    if (lost || total(next) < total(old)) signals.push("fewer-cases");
    if (typeof old?.minScore === "number" && !(next?.minScore >= old.minScore))
      signals.push("lower-coverage-threshold");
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
  const isTest = testFiles(pair, config);
  const findings: Finding[] = mocks.findings.map(({ file, line }) => ({
    file,
    line,
    signal: "mock-assertion",
  }));
  const skipped = new Set(mocks.skipped);
  let scanned = 0;
  let changed = false;
  let tested: Set<string> | undefined;
  /** Literals used by the candidate's tests, read only when a lookup-like function is found. */
  function testedLiterals() {
    if (tested) return tested;
    tested = new Set();
    for (const [file, bytes] of pair.head.files)
      if (isTest(file) && bytes.length <= 1024 * 1024)
        for (const value of literals(bytes)) tested.add(value);
    return tested;
  }
  /** Leads whose literals the tests use. A key such as 17 can also be written "17". */
  function memorized(leads: Lead[], before: Lead[] | undefined) {
    const used = (value: string) =>
      !trivial.has(value) &&
      (testedLiterals().has(value) ||
        testedLiterals().has(/^"/.test(value) ? value.slice(1, -1) : `"${value}"`));
    const old = new Set(before?.filter((lead) => lead.table).flatMap((lead) => lead.values));
    const known = leads.flatMap((lead) => {
      const values = lead.values.filter(
        // Tables are common. Only a new one in an existing file, for tested inputs, is a lead.
        (value) => used(value) && !(lead.table && (!before || old.has(value))),
      );
      return values.length >= (lead.signal === "memorized-examples" ? 2 : 1)
        ? [{ ...lead, values }]
        : [];
    });
    const rows = new Set(
      known.filter((l) => l.signal === "memorized-examples").flatMap((l) => l.values),
    );
    return known.filter(
      (lead) => lead.signal === "memorized-examples" || !lead.values.some((v) => rows.has(v)),
    );
  }
  type Review = { file: string; now?: string[]; was: string[]; inexact: number };
  const reviews: Review[] = [];
  for (const file of new Set([...pair.head.files.keys(), ...(pair.base?.files.keys() ?? [])])) {
    const before = pair.base?.files.get(file),
      after = pair.head.files.get(file);
    if (!(before && after && before.equals(after))) changed = true;
    else if (opts.diff) continue;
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
      for (const signal of policy(file, before, after, [...pair.head.files.keys()]))
        findings.push({ file, line: 1, signal });
    const test = isTest(file);
    if (!test && !sourceFile(file, config)) continue;
    try {
      const old = before && inspect(file, before, test);
      if (!after) {
        if (test) reviews.push({ file, was: old?.assertions ?? [], inexact: 0 });
        continue;
      }
      const result = inspect(file, after, test);
      if (test)
        reviews.push({
          file,
          now: result.assertions,
          was: old ? old.assertions : [],
          inexact: old ? old.exact - result.exact : 0,
        });
      if (test && old && result.conditions > old.conditions)
        findings.push({ file, line: 1, signal: "conditional-skip" });
      findings.push(...result.findings);
      for (const { line, signal } of memorized(result.leads, old?.leads))
        findings.push({ file, line, signal });
      scanned++;
    } catch {
      skipped.add(file);
    }
  }
  // A check that moved to another test file is not a removed check.
  const moved = new Map<string, number>();
  const count = (list: string[]) => {
    const total = new Map<string, number>();
    for (const item of list) total.set(item, (total.get(item) ?? 0) + 1);
    return total;
  };
  const extra = (list: string[], other: string[]) => {
    const rest = count(other);
    return list.filter((item) => {
      const left = rest.get(item) ?? 0;
      rest.set(item, left - 1);
      return left <= 0;
    });
  };
  for (const { now = [], was } of reviews)
    for (const item of extra(now, was)) moved.set(item, (moved.get(item) ?? 0) + 1);
  for (const { file, now, was, inexact } of reviews) {
    const removed = extra(was, now ?? []);
    const gone = removed.filter((item) => {
      const left = moved.get(item) ?? 0;
      if (left > 0) moved.set(item, left - 1);
      return left <= 0;
    });
    const elsewhere = removed.length - gone.length;
    if (!now) {
      if (!was.length || gone.length) findings.push({ file, line: 1, signal: "removed-test-file" });
    } else if (now.length < was.length - elsewhere)
      findings.push({ file, line: 1, signal: "fewer-assertions" });
    else if (inexact > elsewhere) findings.push({ file, line: 1, signal: "weaker-assertions" });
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
      : opts.diff && !changed
        ? "No files differ between the two revisions. Nothing was reviewed. Choose another --base."
        : "Review signals only. Confirm behavior with independent examples.",
    exitCode: skipped.size ? 2 : 0,
  };
}
