import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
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
  expect(p.status, p.stdout + p.stderr).toBe(code);
  expect(p.stdout + p.stderr).not.toMatch(/41234|holdout.json|receipt.json/);
  return JSON.parse(p.stdout);
}

it("generates a holdout without source and replays an external receipt after HEAD changes", () => {
  const reviewer = repo(),
    candidate = repo();
  const target = {
    module: "fee.mjs",
    export: "free",
    criterion: "Free starting at the threshold.",
  };
  const spec = {
    version: 1,
    requirements: [
      {
        ...target,
        id: "fee",
        examples: [
          { args: [41233], expected: false },
          { args: [41235], expected: true },
        ],
      },
    ],
  };
  reviewer.put("spec.json", JSON.stringify(spec));
  reviewer.put(
    "table.json",
    JSON.stringify({
      version: 1,
      ...target,
      axes: [[41233]],
      rules: [{ when: [{ arg: 0, atLeast: 41234 }], expected: true }],
      otherwise: false,
    }),
  );
  const design = [
    "design",
    "--spec",
    "spec.json",
    "--config",
    "table.json",
    "--case",
    "fee",
    "--output",
    "holdout.json",
  ];
  expect(cli(reviewer.root, 0, ...design).generated).toBe(1);
  cli(reviewer.root, 2, ...design);
  const control = candidate.commit({ "fee.mjs": "export const free = n => n >= 41234" });
  const revision = candidate.commit({ "fee.mjs": "export const free = n => n > 41234" });
  const record = join(reviewer.root, "receipt.json");
  const args = [
    "evaluate",
    "--spec",
    join(reviewer.root, "spec.json"),
    "--hidden",
    join(reviewer.root, "holdout.json"),
    "--control",
    control,
    "--record",
  ];
  expect(cli(candidate.root, 1, ...args, record).verdict).toBe("verification-gap");
  const receipt = JSON.parse(readFileSync(record, "utf8"));
  expect(receipt.data.privatePlan.cases[0]).toMatchObject({ args: [41234], expected: true });
  expect(receipt.data.traces[1].values.at(-1)).toEqual([false, false]);
  candidate.commit({ "fee.mjs": "export const free = () => true" });
  expect(cli(candidate.root, 1, "replay", "--record", record)).toMatchObject({
    revision,
    matched: true,
  });
  expect(existsSync(join(candidate.root, ".missedcase"))).toBe(false);
  reviewer.put("receipt.json", JSON.stringify({ ...receipt, sha256: "changed" }));
  cli(candidate.root, 2, "replay", "--record", record);
  cli(candidate.root, 2, ...args, "receipt.json");
  expect(existsSync(join(candidate.root, "receipt.json"))).toBe(false);
});

it("reports syntax leads without executing test code or exposing literal values", () => {
  const r = repo();
  r.commit({
    "a.test.mjs": "assert.equal(f(1), 2);assert.equal(f(2),3)",
    "b.test.mjs": "test('x',()=>{})",
  });
  r.git("rm", "b.test.mjs");
  r.commit({
    "a.test.mjs": "process.exit(0); test.skip('x',()=>{expect(f(41234)).toEqual(f(41234))})",
    "a.mjs": "export const f = x => x===41234; try{}catch{}",
  });
  const data = cli(r.root, 0, "audit", "--diff");
  expect(data.findings.map((f: { signal: string }) => f.signal)).toEqual(
    expect.arrayContaining([
      "early-exit",
      "restricted-tests",
      "self-comparison",
      "literal-answer-branch",
      "empty-catch",
      "fewer-assertions",
      "removed-test-file",
    ]),
  );
});

it("explains and compares public reports and learns only on request", () => {
  const r = repo();
  r.commit({
    "fee.mjs": "export const fee=n=>n+1",
    "missedcase.json": JSON.stringify({
      version: 1,
      dependencies: "none",
      limits: { repetitions: 2 },
      suite: {
        runner: "probe",
        tests: [{ id: "cost", module: "fee.mjs", export: "fee", args: [1], expected: 2 }],
      },
    }),
  });
  const a = cli(r.root, 0, "verify", "--max-mutants", "0");
  expect(cli(r.root, 0, "memory", "insights").runs).toHaveLength(0);
  expect(cli(r.root, 0, "learn", a.id).run).toBe(a.id);
  const b = cli(r.root, 0, "check", "--adaptive");
  expect(cli(r.root, 0, "explain", a.id).baseline).toBe("passed");
  expect(cli(r.root, 0, "compare", a.id, b.id).changes).toHaveLength(1);
});
