// Follow-up experiment. Revisit known code after another check replaced the latest report.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { configSchema } from "../../dist/config.js";
import { check } from "../../dist/engine.js";
import { learnRun } from "../../dist/learning.js";
import { persist } from "../../dist/report.js";
import { fixture } from "./run.mjs";

const root = mkdtempSync(join(tmpdir(), "fault-revisit-"));
try {
  const commit = fixture(root, [
    { id: "range", base: "x >= 0 && x < 5", candidate: "x >= 1 && x < 5", suite: [2, true] },
  ]);
  const head = commit("base");
  const config = configSchema.parse({
    version: 1, dependencies: "none", limits: { repetitions: 2 },
    suite: { runner: "probe", tests: [
      { id: "inside", module: "range.mjs", export: "value", args: [2], expected: true },
    ] },
  });
  const run = async (options) => {
    const result = await check(root, config, options);
    assert.equal(result.exitCode, 0);
    return result;
  };
  const initial = await run({ head });
  persist(root, initial, config);
  learnRun(root, initial.id, config);
  const other = await run({ head, seed: 123 });
  persist(root, other, config);
  const rows = [];
  for (const adaptive of [false, true, true, false, false, true]) {
    const r = await run({ head, incremental: true, adaptive });
    assert.deepEqual(r.mutation.summary, initial.mutation.summary);
    assert.deepEqual(r.mutation.results.map(m => [m.candidate.id, m.status]).sort(),
      initial.mutation.results.map(m => [m.candidate.id, m.status]).sort());
    assert.equal(r.budget.reused.length, adaptive ? initial.mutation.results.length : 0);
    rows.push({ adaptive, id: r.id, processes: r.budget.processes,
      reused: r.budget.reused.length, durationMs: r.budget.durationMs });
  }
  const changed = await run({ head: commit("candidate"), incremental: true, adaptive: true });
  assert.deepEqual(changed.budget.reused, []);
  console.log(JSON.stringify({ version: 1, node: process.version, platform: process.platform, head,
    seed: initial.settings.seed, initial: initial.id, initialProcesses: initial.budget.processes,
    mutation: initial.mutation.summary, intervening: other.id, rows,
    changed: { revision: changed.environment.git.head.revision, reused: changed.budget.reused.length },
  }, null, 2));
} finally {
  rmSync(root, { recursive: true, force: true, maxRetries: 4 });
}
