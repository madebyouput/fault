import { expect, it } from "vitest";
import { reviewLanguage } from "../../src/language-audit.js";

const signals = (after: string, before?: string) =>
  reviewLanguage(
    "blood",
    "a_tests.blood",
    before === undefined ? undefined : Buffer.from(before),
    Buffer.from(after),
  ).map((finding) => finding.signal);
const body = (...lines: string[]) => `test "a" {\n${lines.join("\n")}\n}`;
const call = "verify.check(.{ seed: 1 }) { mut t => t.pick(2) > 1 }";

it("flags proofs that nothing reads, even beside another assertion", () => {
  for (const driver of ["check", "check_compare", "simulate", "simulate_with", "campaign"])
    expect(signals(body(`let _ = verify.${driver}(x)`, "assert true")), driver).toEqual([
      "blood-unchecked-proof",
    ]);
  for (const name of ["proof", "_proof"])
    expect(signals(body(`let ${name} = ${call}`, "assert true"))).toEqual([
      "blood-unchecked-proof",
    ]);
  expect(signals(body(`let p: verify.Proof<()> = ${call}`))).toEqual(["blood-unchecked-proof"]);
  expect(signals(body(`let proof = ${call}`, "let n = other.proof"))).toEqual([
    "blood-unchecked-proof",
  ]);
  expect(signals(`${body(`let proof = ${call}`)}\n${body("proof.assert_ok()")}`)).toEqual([
    "blood-unchecked-proof",
  ]);
});

it("accepts proofs that are asserted, returned or passed on", () => {
  for (const lines of [
    [`let proof = ${call}`, "proof.assert_ok()"],
    [`let _ = ${call}.assert_ok()`],
    [`let proof = ${call}`, "report(proof)"],
    [`let proof = ${call}`, "proof"],
    [`let proof = ${call}`, "if true { proof.assert_ok() }"],
    ["verify.property(.{ seed: 1 }) { mut t => true }"],
    ["let _ = other.verify.check(x)"],
    [`// let _ = ${call}`],
  ])
    expect(signals(body(...lines)), lines.join(" ")).toEqual([]);
});

it("flags runtime skips and removed checks", () => {
  expect(signals(body('std.test.skip("later")'))).toEqual(["blood-skip"]);
  const before = body("assert true", `let _ = ${call}`);
  expect(signals(body("assert true"), before)).toEqual(["blood-fewer-checks"]);
  expect(signals(body("assert true", `let p = ${call}`, "p.assert_ok()"), before)).toEqual([]);
  expect(signals(body("assert true", "verify.property(o) { mut t => true }"), before)).toEqual([]);
});
