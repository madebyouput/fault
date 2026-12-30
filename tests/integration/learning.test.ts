import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import { configSchema } from "../../src/config.js";
import { check } from "../../src/engine.js";
import { snapshots } from "../../src/git.js";
import { learningMemory, learnRun, priorities } from "../../src/learning.js";
import { replay } from "../../src/replay.js";
import { persist } from "../../src/report.js";
import { repo } from "../repository.js";

it("prioritizes repeated failures, ignores unrelated edits and drops stale dependencies selectively", async () => {
  const r = repo();
  const config = configSchema.parse({
    version: 1,
    dependencies: "none",
    limits: { repetitions: 2 },
    cases: ["ordinary", "dependent", "independent"].map((id) => ({
      id,
      module: `${id}.js`,
      export: "ok",
      args: ["synthetic-private-example"],
      expected: true,
      criterion: "Never copy this criterion.",
      control: { args: ["control"], expected: true },
    })),
  });
  const ok = "export const ok=x=>true";
  const bad = "export const ok=x=>x==='control'";
  r.commit({ "ordinary.js": ok, "dependent.js": ok, "independent.js": ok });
  const revision = r.commit({
    "missedcase.json": JSON.stringify(config),
    "dependent.js": "export {ok} from './bridge.js'",
    "bridge.js": "export {ok} from './value.js'",
    "value.js": bad,
    "independent.js": bad,
  });
  const result = await check(r.root, config);
  persist(r.root, result, config);
  const run = learnRun(r.root);
  expect(run).toMatchObject({ run: result.id, revision, provenance: "check", version: 1 });
  expect(run.observations[1]).toMatchObject({
    outcome: "regression",
    confidence: "repeated",
    processes: 8,
    callable: "ok",
  });
  expect(learnRun(r.root, result.id)).toEqual(run);
  expect(run.dependencies).toContainEqual({ from: "bridge.js", to: "value.js" });
  expect(learningMemory(r.root).runs).toHaveLength(1);
  const file = `.missedcase/learning/${run.run}.json`;
  const json = readFileSync(join(r.root, file), "utf8");
  expect(json).not.toMatch(/synthetic-private-example|control|Never copy/);
  // One complete case fits. All remaining work must still be reported.
  const guided = await check(r.root, config, { adaptive: true, limits: { maxProcesses: 8 } });
  expect(guided.cases.map((c) => c.id)).toEqual(["dependent", "independent", "ordinary"]);
  expect(guided.budget.partial).toBe(true);
  expect(guided.exitCode).toBe(result.exitCode);
  persist(r.root, guided, config);
  learnRun(r.root);
  expect(learningMemory(r.root).risks[0]?.failures).toBe(2);
  r.commit({ "notes.md": "irrelevant" });
  expect(learningMemory(r.root).stale).toEqual([]);
  r.commit({ "value.js": ok });
  const memory = learningMemory(r.root);
  expect(memory.stale).toHaveLength(2);
  expect(memory.stale[0]).toMatchObject({ id: "dependent", reason: "dependencies" });
  expect(memory.risks[0]?.module).toBe("independent.js");
  const pair = snapshots(r.root, { worktree: false });
  const active = priorities(pair, config, result.environment, result.review, result.settings);
  expect([...(active?.cases.keys() ?? [])]).toEqual(["independent"]);
  r.put("independent.js", ok);
  expect(learningMemory(r.root).stale.filter((s) => s.reason === "source")).toHaveLength(1);
  r.put("bridge.js", "export {ok} from './ordinary.js'");
  expect(learningMemory(r.root).dependencyChanges[0]).toMatchObject({
    added: [{ from: "bridge.js", to: "ordinary.js" }],
    removed: [{ from: "bridge.js", to: "value.js" }],
  });
  r.put(file, json.replace("regression", "verified-fix"));
  expect(learningMemory(r.root).invalid).toBe(1);
  expect((await replay(r.root, config, guided.id)).id).toBe(guided.id);
});

it("keeps only fingerprints of reduced examples and invalidates them on lockfile changes", async () => {
  const r = repo();
  const config = configSchema.parse({
    version: 1,
    limits: { repetitions: 2 },
    dependencies: "none",
    properties: [
      {
        id: "P",
        module: "limit.js",
        export: "accept",
        criterion: "Synthetic limit",
        generators: [{ kind: "integer", min: 7341701, max: 7341702 }],
        checks: [{ kind: "comparison", arg: 0, op: "<=", bound: 7341702 }],
      },
    ],
  });
  r.commit({
    "limit.js": "export const accept=x=>false",
    "missedcase.json": JSON.stringify(config),
  });
  const result = await check(r.root, config);
  persist(r.root, result, config);
  const run = learnRun(r.root);
  expect(run.observations[0]).toMatchObject({
    kind: "property",
    outcome: "violation",
    edgeCaseSha256: expect.any(String),
  });
  expect(JSON.stringify(run)).not.toContain("734170");
  r.put("package-lock.json", "{}");
  expect(learningMemory(r.root).stale).toEqual([
    { run: result.id, id: "P", reason: "dependencies" },
  ]);
});

it("ranks survivors before a budget cut, excludes incremental hits and freezes replay", async () => {
  const r = repo();
  r.commit({ "limit.js": "export const ok=n=>n>=0 && n<5" });
  const config = configSchema.parse({
    version: 1,
    dependencies: "none",
    limits: { repetitions: 2 },
    suite: {
      runner: "probe",
      tests: [{ id: "zero", module: "limit.js", export: "ok", args: [0], expected: true }],
    },
  });
  const first = await check(r.root, config);
  persist(r.root, first, config);
  learnRun(r.root);
  const survivor = first.mutation?.results.find((m) => m.status === "survived");
  expect(first.mutation?.results[0]?.status).toBe("detected");
  expect(survivor).toBeDefined();
  const limits = { maxMutants: 1 };
  const guided = await check(r.root, config, { adaptive: true, limits });
  expect(guided.mutation?.results[0]?.candidate.id).toBe(survivor?.candidate.id);
  expect(guided.exitCode).toBe(2);
  const different = await check(r.root, config, { adaptive: true, limits, seed: 123 });
  expect(different.mutation?.results[0]?.status).toBe("detected");
  const reused = await check(r.root, config, { incremental: true, limits });
  persist(r.root, reused, config);
  expect(reused.budget.reused).toHaveLength(1);
  expect(learnRun(r.root).observations).toEqual([]);
  // An unrelated seed is now the latest, so only a validated older report can help.
  persist(r.root, different, config);
  const archived = await check(r.root, config, { adaptive: true, incremental: true, limits });
  expect(archived.budget.reused).toEqual([survivor?.candidate.id]);
  expect(archived.id).toBe(guided.id);
  expect(archived.budget.processes).toBe(guided.budget.processes - 2);
  persist(r.root, guided, config);
  r.put(`.missedcase/learning/${first.id}.json`, "invalid");
  expect((await replay(r.root, config, guided.id)).id).toBe(guided.id);
});

it("rejects changed working snapshots and untrusted identifiers", async () => {
  const r = repo();
  r.commit({ "limit.js": "export const ok=n=>n>=0" });
  const config = configSchema.parse({
    version: 1,
    dependencies: "none",
    limits: { repetitions: 2 },
    suite: {
      runner: "probe",
      tests: [{ id: "zero", module: "limit.js", export: "ok", args: [0], expected: true }],
    },
  });
  const report = await check(r.root, config, { worktree: true });
  persist(r.root, report, config);
  r.put("limit.js", "export const ok=n=>n>0");
  expect(() => learnRun(r.root)).toThrow(/snapshot changed/);
  expect(() => learnRun(r.root, "../bad")).toThrow(/Invalid run/);
  expect(learningMemory(r.root).runs).toEqual([]);
});
