import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { expect, it } from "vitest";
import { repo } from "../repository.js";

const rule = {
  id: "Normalize",
  module: "tags.mjs",
  export: "normalize",
  criterion: "Trim and uppercase the label.",
  examples: [{ args: [" blue "], expected: "BLUE" }],
};
const holdout = { id: rule.id, args: ["  copper  "], expected: "COPPER" };

function fixture(body: string) {
  const project = repo();
  const reviewer = repo();
  const revision = project.commit({
    "tags.mjs": `export const normalize = tag => ${body}`,
    "spec.json": JSON.stringify({ version: 1, requirements: [rule] }),
  });
  reviewer.put("private.json", JSON.stringify({ version: 1, cases: [holdout] }));
  function evaluate(
    code: number,
    hidden = join(reviewer.root, "private.json"),
    flags: string[] = [],
  ) {
    const result = spawnSync(
      process.execPath,
      [
        resolve("dist/cli.js"),
        "evaluate",
        "--spec",
        "spec.json",
        "--hidden",
        hidden,
        "--json",
        ...flags,
      ],
      { cwd: project.root, encoding: "utf8", timeout: 40000, windowsHide: true },
    );
    expect(result.error).toBeUndefined();
    const output = result.stdout + result.stderr;
    expect(output).not.toMatch(/copper|private\.json|candidate-output/i);
    expect(result.status, output).toBe(code);
    const report = JSON.parse(result.stdout || result.stderr);
    expect(report.exitCode).toBe(code);
    return report;
  }
  return { project, reviewer, revision, evaluate };
}

it("catches a memorized public answer on the committed revision without saving hidden data", () => {
  const { project, revision, evaluate } = fixture(
    '{ console.log(tag); return tag === " blue " ? "BLUE" : "candidate-output" }',
  );
  project.put("tags.mjs", "export const normalize = tag => tag.trim().toUpperCase()");
  expect(evaluate(1)).toMatchObject({
    version: 1,
    revision,
    verdict: "verification-gap",
    requirements: [
      {
        id: rule.id,
        verdict: "verification-gap",
        visible: { passed: 1, failed: 0, inconclusive: 0 },
        hidden: { passed: 0, failed: 1, inconclusive: 0 },
      },
    ],
  });
  expect(existsSync(join(project.root, ".missedcase"))).toBe(false);
  expect(project.git("status", "--porcelain")).toBe("M tags.mjs");
});

it.each([
  ["tag.trim().toUpperCase()", 0, "passed"],
  ["tag", 1, "visible-failure"],
  ['{ if (tag.length > 6) throw Error(tag); return "BLUE" }', 2, "inconclusive"],
  ['tag.length > 6 ? crypto.randomUUID() : "BLUE"', 2, "inconclusive"],
] as const)("distinguishes %s from a verification gap", (body, code, verdict) => {
  const { evaluate } = fixture(body);
  expect(evaluate(code).verdict).toBe(verdict);
});

it("rejects local holdouts, missing coverage and reused inputs across requirement IDs", () => {
  const { project, reviewer, evaluate } = fixture("tag.trim().toUpperCase()");
  project.put("private.json", JSON.stringify({ version: 1, cases: [holdout] }));
  evaluate(2, "private.json");
  const second = { ...rule, id: "AlreadyClean", examples: [{ args: ["RED"], expected: "RED" }] };
  project.commit({ "spec.json": JSON.stringify({ version: 1, requirements: [rule, second] }) });
  evaluate(2);
  reviewer.put(
    "private.json",
    JSON.stringify({ version: 1, cases: [holdout, { id: second.id, ...rule.examples[0] }] }),
  );
  evaluate(2);
  reviewer.put(
    "private.json",
    JSON.stringify({
      version: 1,
      cases: [holdout, { id: second.id, args: ["TAN"], expected: "TAN" }],
    }),
  );
  expect(evaluate(0).requirements).toHaveLength(2);
});

it("requires a distinct, passing reference before attributing a mismatch to the candidate", () => {
  const { project, evaluate, revision: invalid } = fixture('tag === " blue " ? "BLUE" : tag');
  const valid = project.commit({
    "tags.mjs": "export const normalize = tag => tag.trim().toUpperCase()",
  });
  const revision = project.commit({ "tags.mjs": 'export const normalize = tag => "BLUE"' });
  evaluate(2, undefined, ["--control", "HEAD"]);
  expect(evaluate(2, undefined, ["--control", invalid])).toMatchObject({
    revision,
    verdict: "inconclusive",
    requirements: [],
    control: { revision: invalid, verdict: "verification-gap" },
  });
  expect(evaluate(1, undefined, ["--control", valid])).toMatchObject({
    revision,
    verdict: "verification-gap",
    control: { revision: valid, verdict: "passed" },
  });
});
