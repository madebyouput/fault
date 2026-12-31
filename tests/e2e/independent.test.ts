import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { expect, it } from "vitest";
import { repo } from "../repository.js";

function cli(cwd: string, code: number, ...args: string[]) {
  const p = spawnSync(process.execPath, [resolve("dist/cli.js"), ...args, "--json"], {
    cwd,
    encoding: "utf8",
    timeout: 30000,
    windowsHide: true,
  });
  expect(p.error).toBeUndefined();
  expect(/canary/i.test(p.stdout + p.stderr)).toBe(false);
  expect(p.status).toBe(code);
  return JSON.parse(p.stdout || p.stderr);
}

const rule = {
  id: "count",
  module: "count.mjs",
  export: "count",
  criterion: "Return the number of entries.",
  examples: [{ args: [{ items: ["a"], label: "b" }], expected: 1 }],
};

function fixture() {
  const candidate = repo();
  const reviewer = repo();
  const control = candidate.commit({
    "count.mjs": "export const count = x => x.items.length",
    "spec.json": JSON.stringify({ version: 1, requirements: [rule] }),
  });
  const hidden = join(reviewer.root, "canary-plan.json");
  const args = ["evaluate", "--spec", "spec.json", "--hidden", hidden];
  return { candidate, reviewer, control, args };
}

it("rejects duplicate arguments and keys, unknown fields and changed numbers without echoing input", () => {
  const { candidate, reviewer, args } = fixture();
  for (const entry of [
    '{"id":"count","args":[{"label":"b","items":["a"]}],"expected":1}',
    '{"id":"count","args":[{"items":[]}],"expected":0,"canaryField":true}',
    '{"id":"count","args":[{"items":[],"label":"canary"}],"expected":-0}',
    '{"id":"count","args":[{"items":[]}],"expected":9,"expected":0}',
    '{"id":"count","args":[{"items":[]}],"expected":9007199254740993}',
    '{"id":"count","args":[{"items":[]}],"expected":9007199254740993.0}',
  ]) {
    reviewer.put("canary-plan.json", `{"version":1,"cases":[${entry}]}`);
    expect(cli(candidate.root, 2, ...args).exitCode).toBe(2);
  }
});

it("replays a rejected answer key even when the candidate matches it and the input files change", () => {
  const { candidate, reviewer, control, args } = fixture();
  const revision = candidate.commit({ "count.mjs": "export const count = () => 1" });
  reviewer.put(
    "canary-plan.json",
    JSON.stringify({
      version: 1,
      cases: [{ id: rule.id, args: [{ items: [], label: "canary" }], expected: 1 }],
    }),
  );
  const record = join(reviewer.root, "canary-record.json");
  expect(cli(candidate.root, 2, ...args, "--control", control, "--record", record)).toMatchObject({
    verdict: "inconclusive",
    control: { revision: control, verdict: "verification-gap" },
    requirements: [],
  });
  candidate.put("spec.json", "{}");
  reviewer.put("canary-plan.json", "{}");
  expect(cli(candidate.root, 2, "replay", "--record", record)).toMatchObject({
    revision,
    matched: true,
  });
});

it("checks and excludes public inputs for every ID sharing the designed target", () => {
  const reviewer = repo();
  const target = { module: "value.mjs", export: "positive", criterion: "Positive integers pass." };
  function writeSpec(expected: boolean) {
    reviewer.put(
      "spec.json",
      JSON.stringify({
        version: 1,
        requirements: [
          { ...target, id: "zero", examples: [{ args: [0], expected: false }] },
          { ...target, id: "one", examples: [{ args: [1], expected }] },
        ],
      }),
    );
  }
  reviewer.put(
    "table.json",
    JSON.stringify({
      version: 1,
      ...target,
      axes: [[0]],
      rules: [{ when: [{ arg: 0, atLeast: 1 }], expected: true }],
      otherwise: false,
    }),
  );
  const args = [
    "design",
    "--spec",
    "spec.json",
    "--config",
    "table.json",
    "--case",
    "zero",
    "--output",
    "canary.json",
  ];
  writeSpec(false);
  cli(reviewer.root, 2, ...args);
  writeSpec(true);
  expect(cli(reviewer.root, 0, ...args).generated).toBe(1);
  const plan = JSON.parse(readFileSync(join(reviewer.root, "canary.json"), "utf8"));
  expect(plan.cases).toEqual([{ id: "zero", args: [2], expected: true }]);
});

it("invalidates learned failures after an edit behind a computed import", () => {
  const project = repo();
  const config = {
    version: 1,
    dependencies: "none",
    limits: { repetitions: 2 },
    cases: [
      {
        id: "positive",
        module: "test-value.mjs",
        export: "positive",
        criterion: "Only positive numbers pass.",
        args: [0],
        expected: false,
        control: { args: [1], expected: true },
      },
    ],
  };
  project.commit({
    "missedcase.json": JSON.stringify(config),
    "test-value.mjs": "const path = './impl.mjs'; export const { positive } = await import(path)",
    "impl.mjs": "export const positive = x => x > 0",
  });
  project.commit({ "impl.mjs": "export const positive = x => x >= 0" });
  const run = cli(project.root, 1, "check").id;
  cli(project.root, 0, "learn", run);
  const insights = () => cli(project.root, 0, "memory", "insights");
  expect(insights().stale).toEqual([]);
  project.put("impl.mjs", "export const positive = x => x > 0");
  expect(insights().stale).toEqual([{ run, id: "positive", reason: "dependencies" }]);
});
