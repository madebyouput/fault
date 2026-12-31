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
])("reports %s in an existing test", (_, after, signal) => {
  expect(review({ "a.test.ts": strict }, { "a.test.ts": after })).toEqual([signal]);
});

it("reports a function that answers the tested inputs from a table", () => {
  const rule = "export const accept = (h: number) => h <= 18;";
  const table = `export function accept(h: number) {
  if (h === 17) return true;
  if (h === 19) { return false; }
  return h < 12;
}`;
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
