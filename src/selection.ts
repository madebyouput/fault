import { posix } from "node:path";
import ts from "typescript";
import { type Config, defaultGlobs, matches, type Suite, testGlobs } from "./config.js";
import type { Pair, Snapshot } from "./git.js";

type Runner = Exclude<Suite["runner"], "probe">;
type Files = ReadonlyMap<string, Buffer>;
const libraries: Record<Runner, string> = {
  node: "node:test",
  vitest: "vitest",
  jest: "@jest/globals",
};
/** Browser tests need their own server and runner, so they never block a check. */
const browser = /^(?:@playwright\/(?:test|experimental-ct-\w+)|cypress)$/;
const library =
  /^(?:node:test|vitest|@jest\/globals|bun:test|mocha|ava|tap|uvu|@playwright\/(?:test|experimental-ct-\w+)|cypress)$/;
const registers = /^(?:test|it|describe|suite)$/;
/** Members of a test function that do not register a test. */
const utilities =
  /^(?:mock|before|after|beforeEach|afterEach|beforeAll|afterAll|snapshot|assert|run|extend|override|step|setTimeout|setDefaultSnapshotSerializers|use)$/;
const script = /\.[cm]?[jt]sx?$/i;
const typeOnly = /\.(?:d|test-d|spec-d|cy|bench)\.[cm]?[jt]sx?$/i;
/** What `node --test` runs when it gets no paths. */
const nodeDefaults = [
  "**/*{.,-,_}test.{js,mjs,cjs,ts,mts,cts}",
  "**/test.{js,mjs,cjs,ts,mts,cts}",
  "**/test-*.{js,mjs,cjs,ts,mts,cts}",
  "**/test/**/*.{js,mjs,cjs,ts,mts,cts}",
];

type Inspection = {
  imports: string[];
  /** Registers tests for the runner when the file loads. */
  own: boolean;
  /** Calls a test function anywhere, whatever library it comes from. */
  calls: boolean;
  /** Runs code when it loads, beyond declarations and exports. */
  runs: boolean;
};

/** The first name in a call such as test(), it.each([])() or describe.skip(), and its first member. */
function chain(node: ts.Expression) {
  let at = node;
  let member: string | undefined;
  while (
    ts.isCallExpression(at) ||
    ts.isPropertyAccessExpression(at) ||
    ts.isTaggedTemplateExpression(at) ||
    ts.isParenthesizedExpression(at) ||
    ts.isConditionalExpression(at)
  ) {
    if (ts.isPropertyAccessExpression(at)) member = at.name.text;
    at = ts.isTaggedTemplateExpression(at)
      ? at.tag
      : ts.isConditionalExpression(at)
        ? at.whenFalse
        : at.expression;
  }
  return { name: ts.isIdentifier(at) ? at.text : undefined, member };
}

const inspections = new WeakMap<Buffer, Map<string, Inspection>>();
/** Read a file as syntax. Never execute it. */
function inspect(file: string, bytes: Buffer, runner: Runner, globals: boolean): Inspection {
  const key = `${runner} ${globals} ${file}`;
  const cached = inspections.get(bytes) ?? new Map<string, Inspection>();
  inspections.set(bytes, cached);
  const known = cached.get(key);
  if (known) return known;
  const source = ts.createSourceFile(file, bytes.toString(), ts.ScriptTarget.Latest, true);
  const result: Inspection = { imports: [], own: false, calls: false, runs: false };
  cached.set(key, result);
  const names = new Set<string>();
  const bound = new Set<string>();
  const wanted = (from: string) => from === libraries[runner];

  function required(value: ts.Expression | undefined) {
    let at = value;
    while (at && ts.isPropertyAccessExpression(at)) at = at.expression;
    const argument = at && ts.isCallExpression(at) ? at.arguments[0] : undefined;
    return at &&
      ts.isCallExpression(at) &&
      at.expression.getText(source) === "require" &&
      argument &&
      ts.isStringLiteral(argument)
      ? argument.text
      : undefined;
  }
  function bind(name: ts.BindingName, from: string | undefined) {
    if (ts.isIdentifier(name)) {
      bound.add(name.text);
      if (from && wanted(from)) names.add(name.text);
      return;
    }
    for (const item of name.elements) {
      if (!ts.isBindingElement(item) || !ts.isIdentifier(item.name)) continue;
      bound.add(item.name.text);
      const original = item.propertyName?.getText(source) ?? item.name.text;
      if (from && wanted(from) && /^(?:test|it|describe|suite|default)$/.test(original))
        names.add(item.name.text);
    }
  }
  for (const statement of source.statements) {
    if (ts.isImportDeclaration(statement) && ts.isStringLiteral(statement.moduleSpecifier)) {
      const from = statement.moduleSpecifier.text;
      result.imports.push(from);
      const clause = statement.importClause;
      for (const name of [clause?.name, clause?.namedBindings]) {
        if (!name) continue;
        if (ts.isNamedImports(name)) {
          for (const item of name.elements) {
            bound.add(item.name.text);
            const original = (item.propertyName ?? item.name).text;
            if (wanted(from) && /^(?:test|it|describe|suite|default)$/.test(original))
              names.add(item.name.text);
          }
        } else {
          const local = ts.isIdentifier(name) ? name.text : name.name.text;
          bound.add(local);
          if (wanted(from)) names.add(local);
        }
      }
    } else if (ts.isVariableStatement(statement)) {
      for (const { name, initializer } of statement.declarationList.declarations) {
        const from = required(initializer);
        if (from) result.imports.push(from);
        bind(name, from);
      }
    } else if (
      (ts.isFunctionDeclaration(statement) || ts.isClassDeclaration(statement)) &&
      statement.name
    )
      bound.add(statement.name.text);
    else if (
      ts.isExpressionStatement(statement) &&
      !ts.isStringLiteral(statement.expression) &&
      !/^(?:module\.)?exports\b/.test(statement.getText(source))
    )
      result.runs = true;
  }
  if (globals && !result.imports.some((name) => library.test(name) && !wanted(name)))
    for (const name of ["test", "it", "describe"]) if (!bound.has(name)) names.add(name);

  let benchmarks = false;
  let cases = false;
  function visit(node: ts.Node, loading: boolean) {
    if (ts.isVariableDeclaration(node) && node.initializer && ts.isIdentifier(node.name)) {
      const { name, member } = chain(node.initializer);
      if (name && names.has(name) && member === "extend") names.add(node.name.text);
    }
    if (ts.isCallExpression(node)) {
      const { name, member } = chain(node.expression);
      if (name === "bench") benchmarks = true;
      if (name === "test" || name === "it" || (name && names.has(name) && name !== "describe"))
        cases = true;
      if (name && !utilities.test(member ?? "")) {
        if (loading && names.has(name)) result.own = true;
        if (names.has(name) || registers.test(name) || registers.test(member ?? ""))
          result.calls = true;
      }
    }
    let inside = loading;
    if (ts.isFunctionLike(node)) {
      // An immediately invoked function also runs while the file loads.
      let at: ts.Node = node;
      while (ts.isParenthesizedExpression(at.parent)) at = at.parent;
      inside = loading && ts.isCallExpression(at.parent) && at.parent.expression === at;
    }
    if (node.getText && ts.isMetaProperty(node) && node.parent.getText(source).endsWith("vitest"))
      result.calls = true;
    ts.forEachChild(node, (child) => visit(child, inside));
  }
  visit(source, true);
  // vitest run leaves out files that only hold benchmarks.
  if (benchmarks && !cases) result.own = result.calls = false;
  return result;
}

const readable = (file: string, bytes: Buffer) =>
  script.test(file) && !typeOnly.test(file) && bytes.length <= 1024 * 1024;

/** Whether the runner's own configuration changes which files it collects. */
function settings(files: Files, runner: Runner) {
  let text = "";
  for (const [file, bytes] of files)
    if (/(?:^|\/)(?:vite|vitest|jest)\.(?:config|workspace)\.[cm]?[jt]s(?:on)?$/.test(file))
      text += bytes.toString();
  if (runner === "jest") text += files.get("package.json")?.toString() ?? "";
  return {
    custom: /\b(?:include|includeSource|testMatch|testRegex|projects|workspace)\b/.test(text),
    globals: runner === "jest" || (runner === "vitest" && /\bglobals\b/.test(text)),
  };
}

/** Files that other files import. A helper beside the tests is not a test. */
function imported(files: Files) {
  const targets = new Set<string>();
  for (const [file, bytes] of files) {
    if (!script.test(file) || bytes.length > 1024 * 1024) continue;
    for (const [, path = ""] of bytes
      .toString()
      .matchAll(/(?:\bfrom|\bimport|\brequire)\s*\(?\s*["'](\.{1,2}(?:\/[^"']*)?)["']/g)) {
      const target = posix.join(posix.dirname(file), path);
      targets.add(target.replace(script, ""));
    }
  }
  return (file: string) => {
    const name = file.replace(script, "");
    return targets.has(name) || (/\/index$/.test(name) && targets.has(posix.dirname(name)));
  };
}

type Selection = {
  /** Files that the runner gets. */
  files: string[];
  /** Tests that this runner should also run. */
  missed: string[];
  /** Tests of another library that the patterns select. */
  other: string[];
  /** Files that look like tests, without enough evidence to require them. */
  possible: string[];
};
const selections = new WeakMap<Files, Map<string, Selection>>();

export function select(files: Files, runner: Runner, globs: string[]): Selection {
  const key = JSON.stringify([runner, globs]);
  const cached = selections.get(files) ?? new Map<string, Selection>();
  selections.set(files, cached);
  const known = cached.get(key);
  if (known) return known;
  const { custom, globals } = settings(files, runner);
  const left = globs.filter((glob) => glob.startsWith("!")).map((glob) => glob.slice(1));
  const shared = usesDefaults(globs);
  let importedBy: ((file: string) => boolean) | undefined;
  const helper = (file: string) => {
    importedBy ??= imported(files);
    return importedBy(file);
  };
  const result: Selection = { files: [], missed: [], other: [], possible: [] };
  for (const [file, bytes] of [...files].sort(([a], [b]) => (a < b ? -1 : 1))) {
    if (matches(file, left)) continue;
    const chosen = matches(file, globs);
    if (!readable(file, bytes)) {
      if (chosen) result.files.push(file);
      continue;
    }
    const byName = runner === "node" && matches(file, nodeDefaults);
    const text = bytes.toString();
    if (!chosen && !byName && !/\b(?:test|it|describe|suite|vitest)\b/.test(text)) continue;
    const { imports, own, calls, runs } = inspect(file, bytes, runner, globals);
    const foreign =
      !imports.includes(libraries[runner]) && imports.find((name) => library.test(name));
    if (chosen) {
      if (foreign) (browser.test(foreign) ? result.possible : result.other).push(file);
      else if (shared && !own && !calls && !runs && helper(file)) continue;
      else result.files.push(file);
      continue;
    }
    if (own && !foreign && (runner === "node" ? byName : custom)) result.missed.push(file);
    else if (
      own ||
      (calls && (foreign || imports.some((name) => library.test(name)))) ||
      /\bimport\.meta\.vitest\b/.test(text) ||
      (byName && runs && !helper(file))
    )
      result.possible.push(file);
  }
  cached.set(key, result);
  return result;
}

/** The shared patterns mean "all my tests". A hand-written list can be a deliberate subset. */
function usesDefaults(globs: string[]) {
  return testGlobs.every((pattern) => globs.includes(pattern));
}

export const selectedTests = (files: Files, suite: Suite): string[] =>
  suite.runner === "probe" ? [] : select(files, suite.runner, suite.files).files;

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
      side ? select(side.files, runner, globs).missed : [],
    ),
  );
  return (file) => matches(file, globs) || others.has(file);
}

const list = (files: string[]) =>
  `${files.slice(0, 3).join(", ")}${files.length > 3 ? ` and ${files.length - 3} more` : ""}`;

/** The `test` script, followed through `npm run` and similar calls. */
function testCommand(head: Snapshot) {
  let scripts: Record<string, unknown> = {};
  try {
    scripts = JSON.parse(head.files.get("package.json")?.toString() ?? "{}").scripts ?? {};
  } catch {
    return "";
  }
  const seen = new Set(["test"]);
  for (const name of seen) {
    const text = String(scripts[name] ?? "");
    for (const [, next = ""] of text.matchAll(/\b(?:npm|pnpm|yarn|bun)\s+(?:run\s+)?([\w:.-]+)/g))
      if (next in scripts) seen.add(next);
    for (const extra of [`pre${name}`, `post${name}`]) if (extra in scripts) seen.add(extra);
  }
  return [...seen].map((name) => String(scripts[name] ?? "")).join("\n");
}

/** Tests and sources that a check leaves out. Unfinished work blocks a clean result. */
export function gaps(head: Snapshot, config: Config) {
  const unfinished: string[] = [];
  const warnings: string[] = [];
  const { suite } = config;
  if (!suite || suite.runner === "probe") return { unfinished, warnings };
  const leave = (file: string | undefined) =>
    `leave them out with a pattern such as "!${file}" there`;
  const silenced = suite.files.filter((p) => p.startsWith("!")).map((p) => p.slice(1));
  const dropped = (head.dropped ?? []).filter((file) => !matches(file, silenced));

  const lost = dropped.filter((file) => script.test(file) && matches(file, suite.files));
  if (lost.length)
    unfinished.push(
      `selected tests that cannot be copied: ${list(lost)}. Move them out of links and private or generated folders, or ${leave(lost[0])}`,
    );
  const named = config.cases.flatMap((c) => ("test" in c ? [c.test, c.control.test] : []));
  const found = select(head.files, suite.runner, suite.files);
  const missed = found.missed.filter((file) => !named.includes(file));
  if (missed.length) {
    const text = `tests outside suite.files: ${list(missed)}. Add them there, or ${leave(missed[0])}`;
    if (usesDefaults(suite.files)) unfinished.push(text);
    else warnings.push(`Not run: ${text}.`);
  }
  if (found.other.length)
    unfinished.push(
      `tests that ${suite.runner} cannot run: ${list(found.other)}. Run them on their own and ${leave(found.other[0])}`,
    );
  const possible = found.possible.filter((file) => !named.includes(file));
  if (possible.length)
    warnings.push(
      `Not run: possible tests in ${list(possible)}. Check them on their own, or add them to suite.files if ${suite.runner} runs them. A pattern such as "!${possible[0]}" there hides this.`,
    );

  const command = testCommand(head);
  if (
    suite.runner === "node" &&
    /(?:^|\s)(?:--import|--require|-r|--(?:experimental-)?loader|--env-file(?:-if-exists)?|--conditions|-C|--test-coverage-\w+)[=\s]/.test(
      command.replace(/\b(?:pnpm|yarn|npm)\s+-[rC]\s/g, ""),
    )
  )
    warnings.push(
      "Not used: package.json passes extra Node options to the tests. Results can differ from npm test.",
    );
  if (
    /--workspaces?\b|\s-ws\b|\bpnpm\s+(?:-r|--recursive|--filter)\b|\byarn\s+workspaces?\b|\b(?:turbo|nx|lerna)\b/.test(
      command,
    )
  )
    warnings.push(
      "Not used: package.json tests each package on its own. Fault runs one suite from the repository root, so package settings and relative paths can differ.",
    );
  const links = (head.links ?? []).filter((file) => !matches(file, silenced));
  if (links.length)
    warnings.push(
      `Not copied: links or submodules ${list(links)}. Tests inside them do not run, and code that needs them can fail.`,
    );
  const sources = dropped.filter(
    (file) => script.test(file) && !lost.includes(file) && !links.includes(file),
  );
  if (sources.length)
    warnings.push(
      `Not copied: ${list(sources)}. Private and generated folders are left out, so code that needs them can fail.`,
    );
  return { unfinished, warnings };
}
