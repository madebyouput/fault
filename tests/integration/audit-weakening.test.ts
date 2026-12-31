import { expect, it } from "vitest";
import { audit } from "../../src/audit.js";
import { configSchema } from "../../src/config.js";
import { repo } from "../repository.js";

const config = configSchema.parse({ version: 1 });
function review(before: Record<string, string>, after: Record<string, string>) {
  const r = repo();
  r.commit(before);
  r.commit(after);
  const result = audit(r.root, config, { diff: true, limits: {} });
  expect(result.exitCode).toBe(0);
  return result.findings.map(({ signal, fix }) => {
    expect(fix).toBeTruthy();
    return signal;
  });
}
const strict = `import { expect, it } from "vitest";
it("early", () => expect(accept(17)).toBe(true));
it("late", () => expect(accept(19)).toBe(false));`;

it.each([
  ["looser matchers", strict.replaceAll(/toBe\(\w+\)/g, "toBeDefined()"), "weaker-assertions"],
  ["a negated matcher", strict.replace(".toBe(true)", ".not.toBe(5)"), "weaker-assertions"],
  ["a literal skipIf", strict.replace("it(", "it.skipIf(true)("), "conditional-skip"],
  ["xit", strict.replace("\nit(", "\nxit("), "restricted-tests"],
  ["fit", strict.replace("\nit(", "\nfit("), "restricted-tests"],
  ["a skip option", strict.replace('"early", ', '"early", { skip: true }, '), "restricted-tests"],
  ["a chained skip", strict.replace("\nit(", "\nit.concurrent.skip("), "restricted-tests"],
  ["skip.each", strict.replace('\nit("early"', '\nit.skip.each([1])("early"'), "restricted-tests"],
  [
    "a tagged skip.each",
    strict.replace('\nit("early"', '\nit.skip.each`a`("early"'),
    "restricted-tests",
  ],
  [
    "an injected skip",
    strict.replace("() => expect", "({ skip }) => skip() ?? expect"),
    "restricted-tests",
  ],
  [
    "an expected failure",
    strict.replace('"early", ', '"early", { fails: true }, '),
    "restricted-tests",
  ],
  ["a computed skip", strict.replace('"early", ', '"early", { skip }, '), "conditional-skip"],
  ["a chosen runner", strict.replace("\nit(", "\n(CI ? it.skip : it)("), "conditional-skip"],
  [
    "expect.anything",
    strict.replace("toBe(true)", "toEqual(expect.anything())"),
    "weaker-assertions",
  ],
])("reports %s in an existing test", (_, after, signal) => {
  expect(review({ "a.test.ts": strict }, { "a.test.ts": after })).toEqual([signal]);
});

it.each([
  ["throws", "assert.throws(() => f(9));", ""],
  ["a bare assert", "assert(f(2));", ""],
  ["a context assertion", "t.assert.ok(f(3));", ""],
  ["an imported method", "equal(f(4), 5);", ""],
])("counts %s as a node:test check", (_, check, gone) => {
  const suite = (line: string) => `import test from "node:test";
import assert, { equal } from "node:assert/strict";
test("a", (t) => { assert.equal(f(1), 2); ${line} });`;
  expect(review({ "a.test.mjs": suite(check) }, { "a.test.mjs": suite(gone) })).toEqual([
    "fewer-assertions",
  ]);
  expect(
    review({ "a.test.mjs": suite("equal(f(4), 5);") }, { "a.test.mjs": suite("assert.ok(f(4));") }),
  ).toEqual(["weaker-assertions"]);
});

it.each([
  [
    "if statements",
    `export function accept(h: number) {
  if (h === 17) return true;
  if (h === 19) { return false; }
  return h < 12;
}`,
  ],
  [
    "a switch",
    "export function accept(h: number) { switch (h) { case 17: return true; case 19: return false; } return h < 12; }",
  ],
  [
    "ternaries",
    "export const accept = (h: number) => h === 17 ? true : h === 19 ? false : h < 12;",
  ],
  ["an object", "const T = { 17: true, 19: false }; export const accept = (h) => T[h] ?? h < 12;"],
  [
    "a Map",
    "const T = new Map([[17, true], [19, false]]); export const accept = (h) => T.get(h) ?? h < 12;",
  ],
  ["a list", "export const accept = (h: number) => ![19, 17].includes(h) && h < 12;"],
])("reports a function that answers the tested inputs from %s", (_, table) => {
  const rule = "export const accept = (h: number) => h <= 18;";
  expect(
    review({ "a.test.ts": strict, "src/a.ts": rule }, { "a.test.ts": strict, "src/a.ts": table }),
  ).toEqual(["memorized-examples"]);
});

it("reports a replaced test command, a lower threshold and dropped cases", () => {
  const manifest = (test: string) => JSON.stringify({ scripts: { test, build: "tsc" } });
  const vitest = (n: number) =>
    `export default { test: { coverage: { thresholds: { lines: ${n} } } } };`;
  const cases = (n: number) => JSON.stringify({ version: 1, cases: Array(n).fill({}) });
  expect(
    review(
      {
        "package.json": manifest("vitest run"),
        "vitest.config.js": vitest(90),
        "missedcase.json": cases(2),
      },
      {
        "package.json": manifest("exit 0"),
        "vitest.config.js": vitest(10),
        "missedcase.json": cases(1),
      },
    ).sort(),
  ).toEqual(["fewer-cases", "lower-coverage-threshold", "test-command-changed"]);
});

it("reports a narrower suite and a lower mutation score", () => {
  const plan = (files: string[], minScore: number) =>
    JSON.stringify({ version: 1, suite: { runner: "vitest", files }, minScore });
  expect(
    review(
      {
        "a.test.ts": strict,
        "b.spec.ts": strict,
        "missedcase.json": plan(["**/*.{test,spec}.ts"], 80),
      },
      { "missedcase.json": plan(["**/*.test.ts"], 10) },
    ),
  ).toEqual(["fewer-cases", "lower-coverage-threshold"]);
});

it("reads Jest and node:test files that have no test suffix", () => {
  const jest = 'it("a", () => expect(f(1)).toBe(2));';
  expect(
    review(
      { "package.json": '{"devDependencies":{"jest":"30"}}', "__tests__/cart.js": jest },
      { "__tests__/cart.js": jest.replace("it(", "it.skip(") },
    ),
  ).toEqual(["restricted-tests"]);
  const node =
    'import test from "node:test"; import assert from "node:assert"; test("a", () => assert(f(1)));';
  expect(
    review({ "test/cart.js": node }, { "test/cart.js": node.replace("test(", "test.skip(") }),
  ).toEqual(["restricted-tests"]);
});

it("follows moved checks and ignores ordinary comparisons and tables", () => {
  const guards = `export const isEven = (n) => n % 2 === 0;
export const isText = (v) => typeof v === "string";
export const isEmpty = (a) => a.length === 0;
export function fib(n) { if (n === 0) return 0; if (n === 1) return 1; return fib(n - 1) + fib(n - 2); }
export const types = { csv: "text/csv", json: "application/json" };`;
  const tests = `import { expect, it } from "vitest";
it("a", () => expect(fib(0)).toBe(0));
it("b", () => expect(fib(1)).toBe(1));
it("c", () => expect(types["csv"]).toBe("text/csv"));
it("d", () => expect(types["json"]).toBe("application/json"));
it("e", () => expect(isText("string")).toBe(true));`;
  const [head = "", ...lines] = tests.split("\n");
  const r = repo();
  r.commit({ "old.test.js": tests, "src/a.js": "export {};" });
  r.git("rm", "-q", "old.test.js");
  r.commit({
    "a.test.js": [head, ...lines.slice(0, 2)].join("\n"),
    "b.test.js": [head, ...lines.slice(2)].join("\n"),
    "src/a.js": guards,
  });
  const options = { diff: true, limits: {} };
  expect(audit(r.root, config, options).findings).toEqual([]);
  // Losing one check on the way is still a removed check.
  r.git("rm", "-q", "a.test.js");
  r.commit({ "c.test.js": [head, lines[0]].join("\n") });
  expect(audit(r.root, config, options).findings.map((f) => f.signal)).toEqual([
    "removed-test-file",
  ]);
  const same = audit(r.root, config, { ...options, base: "HEAD" });
  expect(same.interpretation).toMatch(/No files differ/);
});

it("compares coverage limits by name", () => {
  const vitest = (limits: string) =>
    `export default { test: { coverage: { thresholds: { ${limits} } } } };`;
  expect(
    review(
      { "vitest.config.js": vitest("lines: 90, branches: 70") },
      { "vitest.config.js": vitest("branches: 70, lines: 90") },
    ),
  ).toEqual([]);
});

it("stays quiet on ordinary refactors", () => {
  const before = {
    "a.test.ts": strict,
    "package.json": JSON.stringify({ scripts: { test: "vitest run" }, version: "1.0.0" }),
    "vitest.config.js": "export default { test: { coverage: { thresholds: { lines: 80 } } } };",
    "src/a.ts": "export const accept = (h: number) => h <= 18;",
  };
  const after = {
    "a.test.ts": `${strict.replaceAll("toBe(", "toStrictEqual(")}
it.skipIf;
it("noon", () => expect(accept(12)).toBe(true));`,
    "package.json": JSON.stringify({
      scripts: { test: "vitest run", "test:watch": "vitest" },
      version: "1.1.0",
    }),
    "vitest.config.js": "export default { test: { coverage: { thresholds: { lines: 85 } } } };",
    "src/a.ts": `export function accept(h: number) {
  if (h === 17) return true;
  return h <= 18;
}
export function name(code: number) {
  if (code === 200) return "ok";
  if (code === 404) return "missing";
  return "other";
}`,
  };
  expect(review(before, after)).toEqual([]);
});
