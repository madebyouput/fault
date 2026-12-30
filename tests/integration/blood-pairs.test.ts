import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { reviewLanguage } from "../../src/language-audit.js";

const audit = (src: string) =>
  reviewLanguage("blood", "packing_tests.blood", undefined, Buffer.from(src));
const sample = readFileSync("examples/blood/packing_tests.blood", "utf8");

it("reports the unreachable capacity and quantity pairs even within the default range", () => {
  expect(audit(sample)).toEqual([{ line: 5, signal: "blood-correlated-seed" }]);
  expect(audit(sample.replace("seed % 2", "(seed / 8) % 2"))).toEqual([]);
  expect(audit(sample.replace("seed % 8", "seed % 7"))).toEqual([]);
  expect(audit(sample.replace("seed % 8", "seed % 8 / 2"))).toEqual([]);
  expect(audit(sample.replace("seed % 2", "units % 2"))).toEqual([]);
  expect(audit(sample.replace("seed % 2", "seed % 8"))).toEqual([
    { line: 5, signal: "blood-correlated-seed" },
  ]);
  expect(audit('test "a" (s: u64) { let n = s % 8 }\ntest "b" (s: u64) { let n = s % 2 }')).toEqual(
    [],
  );
});

it("agrees with exhaustive enumeration of each small pair including non-dividing periods", () => {
  for (let a = 1; a <= 16; a++)
    for (let b = 1; b <= 16; b++) {
      const observed = new Set<number>();
      for (let k = 0; k < a * b; k++) observed.add((k % a) * b + (k % b));
      const src = sample
        .replace("seed % 8", `seed % ${a}`)
        .replace("capacity = seed % 2", `capacity = seed % ${b}`);
      expect(
        audit(src).some((f) => f.signal === "blood-correlated-seed"),
        `${a} x ${b}`,
      ).toBe(observed.size < a * b);
    }
});
