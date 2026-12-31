import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";

const suite = (file: string) => new URL(`../../benchmarks/suite/${file}`, import.meta.url).href;
const { loadCorpus, validate, verifyFrozen } = await import(suite("corpus.mjs"));
const { evaluatePlans, score } = await import(suite("run.mjs"));

describe("FB-001 corpus", () => {
  test("keeps frozen inputs, labels and controls consistent", async () => {
    expect(verifyFrozen()).toMatch(/^[a-f0-9]{64}$/);
    const modules = await loadCorpus();
    const facts = await validate(modules, { samples: 200 });
    const candidates = modules.flatMap((m: { candidates: { kind: string }[] }) => m.candidates);
    expect(facts.size).toBe(candidates.length);
    expect(candidates.filter((c: { kind: string }) => c.kind === "faulty")).toHaveLength(30);
    expect(candidates.filter((c: { kind: string }) => c.kind === "control")).toHaveLength(15);
    for (const module of modules) {
      const { spec, hidden, skipped } = evaluatePlans(module);
      expect(spec.requirements[0].examples.length + skipped.visibleThrows).toBe(
        module.visible.length,
      );
      expect(hidden.cases.length + skipped.holdoutThrows).toBe(module.holdout.length);
    }
  });

  test("does not count inconclusive results as detections or passes", () => {
    const row = (kind: string, status: string) => ({ kind, arms: { a: { status } } });
    const rows = [
      row("faulty", "detected"),
      row("faulty", "pass"),
      row("faulty", "inconclusive"),
      row("control", "detected"),
      row("control", "inconclusive"),
    ];
    expect(score(rows, "a")).toMatchObject({
      detected: 1,
      missed: 1,
      inconclusiveFaulty: 1,
      falsePositives: 1,
      precision: 0.5,
      recall: 0.333,
      blockedFaulty: 2,
      blockedControls: 2,
    });
  });
});

describe("FB-001 published results", () => {
  test("recomputes the summary from the recorded candidates", () => {
    const result = JSON.parse(readFileSync(new URL(suite("results.json")), "utf8"));
    expect(result.frozenSha256).toBe(verifyFrozen());
    for (const [arm, summary] of Object.entries<Record<string, unknown>>(result.summary))
      expect(score(result.candidates, arm)).toEqual(summary.all);
  });
});
