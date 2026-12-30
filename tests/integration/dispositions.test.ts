import { expect, it } from "vitest";
import { configSchema } from "../../src/config.js";
import { annotate, dispositions } from "../../src/dispositions.js";
import { check } from "../../src/engine.js";
import { persist, readReport } from "../../src/report.js";
import { repo } from "../repository.js";

it("keeps contradictory reviews as history without rewriting evidence or acceptance", async () => {
  const r = repo();
  const revision = r.commit({ "fee.mjs": "export const free = n => n >= 50" });
  const config = configSchema.parse({
    version: 1,
    dependencies: "none",
    limits: { repetitions: 2 },
    suite: {
      runner: "probe",
      tests: [{ id: "high", module: "fee.mjs", export: "free", args: [51], expected: true }],
    },
  });
  const report = await check(r.root, config);
  persist(r.root, report, config);
  const mutant = report.mutation?.results[0]?.candidate.id ?? "";
  expect(dispositions(r.root)).toEqual([]);
  expect(() => annotate(r.root, report.id, mutant, "notes")).toThrow();
  expect(() => annotate(r.root, report.id, "other", "confirmed")).toThrow();
  for (const label of ["false-positive", "confirmed"])
    expect(annotate(r.root, report.id, mutant, label)).toMatchObject({
      revision,
      classification: label,
    });
  expect(dispositions(r.root)).toHaveLength(2);
  expect(readReport(r.root, report.id)).toEqual(report);
});
