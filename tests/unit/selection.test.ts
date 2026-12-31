import { expect, it } from "vitest";
import { configSchema, defaultGlobs } from "../../src/config.js";
import type { Snapshot } from "../../src/git.js";
import { gaps, select } from "../../src/selection.js";

type Runner = "node" | "vitest" | "jest";
const buffers = (files: Record<string, string>) =>
  new Map(Object.entries(files).map(([name, text]) => [name, Buffer.from(text)]));
const pick = (runner: Runner, files: Record<string, string>, globs = defaultGlobs(runner)) =>
  select(buffers(files), runner, globs);
function report(runner: Runner, files: Record<string, string>, extra: Partial<Snapshot> = {}) {
  const head = { revision: "", tree: "", locks: "", omitted: 0, files: buffers(files), ...extra };
  const config = configSchema.parse({ version: 1, suite: { runner, files: defaultGlobs(runner) } });
  const { unfinished, warnings } = gaps(head as unknown as Snapshot, config);
  return { unfinished: unfinished.join("\n"), warnings: warnings.join("\n") };
}
const ok = { "test/ok.test.js": 'import test from "node:test"; test("ok", () => {});' };

it.each([
  ["void", 'import test from "node:test"; void test("a", () => {});'],
  ["an assigned promise", 'import test from "node:test"; const p = test("a", () => {}); await p;'],
  ["a namespace", 'import * as t from "node:test"; t.test("a", () => {});'],
  ["a renamed default", 'import { default as check } from "node:test"; check("a", () => {});'],
  ["a required member", 'const test = require("node:test").test; test("a", () => {});'],
  ["a loop", 'import test from "node:test"; for (const n of [1]) test(String(n), () => {});'],
  ["a condition", 'import test from "node:test"; if (process.env.CI) { test("a", () => {}); }'],
  ["a choice", 'import test from "node:test"; (process.env.CI ? test.skip : test)("a", () => {});'],
  ["a started function", 'import test from "node:test"; (async () => { await test("a"); })();'],
])("requires a node:test file that registers with %s", (_, source) => {
  expect(pick("node", { ...ok, "test/cart.js": source }).missed).toEqual(["test/cart.js"]);
});

it.each([
  ["a plain assert script", 'import assert from "node:assert"; assert.equal(1, 2);'],
  ["tests from a helper", 'import { check } from "./helper.js"; check("a", 1);'],
])("names %s that node --test would run", (_, source) => {
  const files = {
    ...ok,
    "test/cart.js": source,
    "test/helper.js": "export const check = () => {};",
  };
  expect(pick("node", files)).toMatchObject({ missed: [], possible: ["test/cart.js"] });
  expect(report("node", files).warnings).toMatch(/Not run: possible tests in test\/cart\.js/);
});

it("requires unusual test names only when the runner is configured for them", () => {
  const file = (source: string) => ({ "src/cart.check.js": source });
  const own = file('import { expect, test } from "vitest"; test("a", () => {});');
  const include = {
    "vitest.config.ts": 'export default { test: { include: ["**/*.check.js"] } };',
  };
  expect(pick("vitest", { ...own, ...include }).missed).toEqual(["src/cart.check.js"]);
  expect(pick("vitest", own).possible).toEqual(["src/cart.check.js"]);
  const extended = file(
    'import { test as base } from "vitest"; const test = base.extend({}); test("a", () => {});',
  );
  expect(pick("vitest", { ...extended, ...include }).missed).toEqual(["src/cart.check.js"]);
  const fixtures = file('import { expect } from "vitest"; import { test } from "./f"; test("a");');
  expect(pick("vitest", { ...fixtures, ...include }).possible).toEqual(["src/cart.check.js"]);
  const inside = file(
    "export const f = 1; if (import.meta.vitest) { const { it } = import.meta.vitest; it('a'); }",
  );
  expect(pick("vitest", { ...inside, ...include }).possible).toEqual(["src/cart.check.js"]);
  const jest = file('import { expect } from "@jest/globals"; it("a", () => expect(1).toBe(1));');
  const match = { "jest.config.js": 'module.exports = { testMatch: ["**/*.check.js"] };' };
  expect(pick("jest", { ...jest, ...match }).missed).toEqual(["src/cart.check.js"]);
});

it("does not mistake samples, scripts, types, benchmarks or helpers for tests", () => {
  const vitest = {
    "vitest.config.ts": "export default { test: { include: [], globals: true } };",
    "scripts/check.js": 'function test(name, fn) { fn(); } test("site", () => {});',
    "scripts/other.js": 'import { test } from "./check.js"; test("site", () => {});',
    "src/a.test-d.ts": 'import { test } from "vitest"; test("type", () => {});',
    "src/a.speed.ts":
      'import { bench, describe } from "vitest"; describe("a", () => { bench("b"); });',
  };
  expect(pick("vitest", vitest)).toEqual({ files: [], missed: [], other: [], possible: [] });
  // node --test would not run a sample outside test/. It is only worth a mention.
  const sample = {
    ...ok,
    "fixtures/input.js": 'import test from "node:test"; test("a", () => {});',
  };
  expect(pick("node", sample)).toMatchObject({ missed: [], possible: ["fixtures/input.js"] });
  const helper = {
    "test/ok.test.js":
      'import test from "node:test"; import "./test-utils.js"; test("ok", () => {});',
    "test/test-utils.js": "export const user = {};",
  };
  expect(pick("node", helper).files).toEqual(["test/ok.test.js"]);
});

it("keeps other runners apart and never lets another unit runner pass unseen", () => {
  const files = {
    "a.test.js": 'import { test } from "vitest"; test("a", () => {});',
    "e2e/login.spec.ts": 'import { test } from "@playwright/test"; test("login", () => {});',
    "cli/cli.test.js": 'import test from "node:test"; test("a", () => {});',
  };
  expect(pick("vitest", files)).toMatchObject({
    files: ["a.test.js"],
    other: ["cli/cli.test.js"],
    possible: ["e2e/login.spec.ts"],
  });
  expect(report("vitest", files).unfinished).toMatch(/vitest cannot run: cli\/cli\.test\.js/);
  const left = pick("vitest", files, [...defaultGlobs("vitest"), "!cli/**", "!e2e/**"]);
  expect(left).toEqual({ files: ["a.test.js"], missed: [], other: [], possible: [] });
});

it("names links, submodules, runner options and per-package suites", () => {
  const manifest = (scripts: object) => ({ ...ok, "package.json": JSON.stringify({ scripts }) });
  const links = { dropped: ["shared"], links: ["shared"] };
  expect(report("node", ok, links).warnings).toMatch(/links or submodules shared/);
  const chained = { test: "npm run unit", unit: "node --import ./setup.mjs --test" };
  expect(report("node", manifest(chained)).warnings).toMatch(/extra Node options/);
  const coverage = { test: "node --test --test-coverage-lines=100" };
  expect(report("node", manifest(coverage)).warnings).toMatch(/extra Node options/);
  expect(report("node", manifest({ test: "npm test --workspaces" })).warnings).toMatch(
    /each package on its own/,
  );
  expect(report("node", manifest({ test: "node --test" }))).toEqual({
    unfinished: "",
    warnings: "",
  });
});
