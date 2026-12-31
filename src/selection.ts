import ts from "typescript";
import { type Config, defaultGlobs, matches, type Suite, testGlobs } from "./config.js";
import type { Pair, Snapshot } from "./git.js";

type Runner = Exclude<Suite["runner"], "probe">;
const libraries: Record<Runner, RegExp> = {
  node: /^node:test$/,
  vitest: /^vitest$/,
  jest: /^@jest\/globals$/,
};
const otherLibraries =
  /^(?:node:test|vitest|@jest\/globals|bun:test|@playwright\/test|cypress|mocha|ava|tap|uvu)$/;
const registers = /^(?:test|it|describe|suite)$/;
const script = /\.[cm]?[jt]sx?$/i;

/** The first identifier of a call such as test(), it.each([])() or describe.skip(). */
function root(node: ts.Expression): string | undefined {
  let at = node;
  while (ts.isCallExpression(at) || ts.isPropertyAccessExpression(at)) at = at.expression;
  return ts.isIdentifier(at) ? at.text : undefined;
}

/** A file that registers tests for this runner at its top level. Read as syntax, never executed. */
function registersTests(file: string, bytes: Buffer, runner: Runner) {
  if (!script.test(file) || /\.(?:d|cy)\.[cm]?[jt]sx?$/i.test(file) || bytes.length > 1024 * 1024)
    return false;
  const text = bytes.toString();
  if (!/\b(?:test|it|describe|suite)\b/.test(text)) return false;
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, false);
  const imports: string[] = [];
  const names = new Set<string>();
  let calls = false;
  for (const statement of source.statements) {
    if (ts.isImportDeclaration(statement) && ts.isStringLiteral(statement.moduleSpecifier)) {
      imports.push(statement.moduleSpecifier.text);
      const clause = statement.importClause;
      if (!libraries[runner].test(statement.moduleSpecifier.text) || !clause) continue;
      if (clause.name) names.add(clause.name.text);
      if (clause.namedBindings && ts.isNamedImports(clause.namedBindings))
        for (const item of clause.namedBindings.elements)
          if (registers.test((item.propertyName ?? item.name).text)) names.add(item.name.text);
    }
    if (ts.isVariableStatement(statement))
      for (const { initializer: value, name } of statement.declarationList.declarations) {
        const from =
          value &&
          ts.isCallExpression(value) &&
          root(value) === "require" &&
          value.arguments[0] &&
          ts.isStringLiteral(value.arguments[0])
            ? value.arguments[0].text
            : undefined;
        if (!from) continue;
        imports.push(from);
        if (!libraries[runner].test(from)) continue;
        if (ts.isIdentifier(name)) names.add(name.text);
        else if (ts.isObjectBindingPattern(name))
          for (const item of name.elements)
            if (ts.isIdentifier(item.name)) names.add(item.name.text);
      }
  }
  if (runner !== "node" && !imports.some((name) => otherLibraries.test(name)))
    for (const name of ["test", "it", "describe"]) names.add(name);
  if (!names.size) return false;
  for (const statement of source.statements) {
    if (!ts.isExpressionStatement(statement)) continue;
    const call = ts.isAwaitExpression(statement.expression)
      ? statement.expression.expression
      : statement.expression;
    if (ts.isCallExpression(call) && names.has(root(call) ?? "")) calls = true;
  }
  return calls;
}

export function unselectedTests(
  files: ReadonlyMap<string, Buffer>,
  runner: Runner,
  globs: string[],
  ignored: string[] = [],
) {
  return [...files]
    .filter(
      ([file, bytes]) =>
        !matches(file, globs) && !matches(file, ignored) && registersTests(file, bytes, runner),
    )
    .map(([file]) => file)
    .sort();
}

/** Which files the audits read as tests. Without a config, follow the project's runner. */
export function testFiles(pair: Pair, config: Config): (file: string) => boolean {
  if (config.suite && config.suite.runner !== "probe") {
    const { files } = config.suite;
    return (file) => matches(file, files);
  }
  const text = pair.head.files.get("package.json")?.toString() ?? "";
  const runner = (["vitest", "jest"] as const).find((name) => text.includes(`"${name}"`)) ?? "node";
  const globs = defaultGlobs(runner);
  const others = new Set(
    [pair.head, pair.base].flatMap((side) =>
      side ? unselectedTests(side.files, runner, globs) : [],
    ),
  );
  return (file) => matches(file, globs) || others.has(file);
}

const list = (files: string[]) =>
  `${files.slice(0, 3).join(", ")}${files.length > 3 ? ` and ${files.length - 3} more` : ""}`;

function testCommand(head: Snapshot) {
  try {
    const command = JSON.parse(head.files.get("package.json")?.toString() ?? "{}").scripts?.test;
    return typeof command === "string" ? command : "";
  } catch {
    return "";
  }
}

/** Tests and sources that a check leaves out. Unfinished work blocks a clean result. */
export function gaps(head: Snapshot, config: Config) {
  const unfinished: string[] = [];
  const warnings: string[] = [];
  const dropped = head.dropped ?? [];
  const { suite } = config;
  if (suite && suite.runner !== "probe") {
    const lost = dropped.filter(
      (file) => script.test(file) && matches(file, suite.files) && !matches(file, config.exclude),
    );
    if (lost.length)
      unfinished.push(
        `selected tests that cannot be copied: ${list(lost)}. Move them out of links and private or generated folders, or add them to exclude`,
      );
    const named = config.cases.flatMap((c) => ("test" in c ? [c.test, c.control.test] : []));
    const missed = unselectedTests(head.files, suite.runner, suite.files, [
      ...config.exclude,
      ...named,
    ]);
    if (missed.length) {
      const text = `tests outside suite.files: ${list(missed)}. Add them there, or to exclude`;
      // The shared patterns mean "all my tests". A hand-written list can be a deliberate subset.
      if (testGlobs.every((pattern) => suite.files.includes(pattern))) unfinished.push(text);
      else warnings.push(`Not run: ${text}.`);
    }
  }
  const runnerFlags =
    /(?:^|\s)(?:--import|--require|-r|--(?:experimental-)?loader|--env-file(?:-if-exists)?|--conditions|-C)[=\s]/;
  if (suite?.runner === "node" && runnerFlags.test(testCommand(head)))
    warnings.push(
      "Not used: package.json passes extra Node options to the tests. Results can differ from npm test.",
    );
  const sources = dropped.filter(
    (file) =>
      script.test(file) &&
      !matches(file, config.exclude) &&
      !(suite && suite.runner !== "probe" && matches(file, suite.files)),
  );
  if (sources.length)
    warnings.push(
      `Not copied: ${list(sources)}. Links and private or generated folders are left out, so code that needs them can fail.`,
    );
  return { unfinished, warnings };
}
