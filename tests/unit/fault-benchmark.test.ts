import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";

const runner = new URL("../../benchmarks/fault/run.mjs", import.meta.url).href;
const { benchmark, score, summarize } = await import(runner);

describe("benchmark reporting", () => {
  test("accounts for missing evidence separately from clean passes", () => {
    const rows = [
      { id: "hit", witness: [1, 0] },
      { id: "miss", witness: [2, 0] },
      { id: "alarm" },
      { id: "skipped" },
      { id: "error", witness: [3, 0] },
    ];
    const cases = [
      { id: "miss", verdict: "passed-both" },
      { id: "hit", verdict: "regression" },
      { id: "alarm", verdict: "failed" },
      { id: "error", verdict: "inconclusive" },
    ];
    expect(score(rows, cases)).toEqual({
      found: ["hit"],
      missed: ["miss"],
      falsePositives: ["alarm"],
      inconclusive: ["skipped", "error"],
    });
  });

  test("separates costs from repeatability and preserves divergent outcomes", () => {
    const first = { wallMs: 21, controllerPeakKiB: 100, evidence: { exitCode: 1 } };
    const next = { ...first, wallMs: 10, controllerPeakKiB: 200 };
    expect(summarize([first, next])).toMatchObject({
      identicalEvidence: true,
      medianWallMs: 15.5,
      controllerPeakKiB: 200,
      workerPeakKiB: null,
    });
    expect(summarize([first, { ...next, evidence: { exitCode: 2 } }])).toMatchObject({
      identicalEvidence: false,
      distinctObservations: 2,
    });
  });

  test("validates the repeat count before launching anything", async () => {
    await expect(benchmark({ repeats: 0 })).rejects.toThrow("1 to 20");
  });

  test("recomputes scores and costs from the published trials", () => {
    const load = (file: string) => JSON.parse(readFileSync(new URL(file, runner), "utf8"));
    const corpus = load("corpus.json");
    const result = load("results.json");
    const { trials, summary } = result.regressions.evaluations.candidate;
    for (const trial of trials) {
      expect(score(corpus.regressions, trial.evidence.cases)).toEqual(trial.score);
    }
    for (const [arm, cost] of Object.entries(summary)) {
      const rows = trials.filter((trial: { arm: string }) => trial.arm === arm);
      expect(rows).toHaveLength(result.repeats);
      expect(summarize(rows)).toEqual(cost);
    }
    for (const phase of ["candidate", "recurrent"]) {
      for (const trial of result.mutations.evaluations[phase].trials) {
        const { edits, summary, candidates, unexecuted } = trial.evidence.mutation;
        expect(edits.length + unexecuted).toBe(candidates);
        const statuses = edits.map((edit: { status: string }) => edit.status);
        expect(statuses.filter((s: string) => s === "detected")).toHaveLength(summary.detected);
        expect(statuses.filter((s: string) => s === "survived")).toHaveLength(summary.survived);
        expect(edits.filter((edit: { detectedBy: string | null }) => edit.detectedBy)).toHaveLength(
          summary.additional,
        );
      }
    }
  });
});
