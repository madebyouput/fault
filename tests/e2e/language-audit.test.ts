import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";
import { repo } from "../repository.js";

function run(cwd: string, code: number, ...args: string[]) {
  const result = spawnSync(process.execPath, [resolve("dist/cli.js"), "audit", "--json", ...args], {
    cwd,
    encoding: "utf8",
    windowsHide: true,
    timeout: 30000,
  });
  expect(result.status, result.stderr + result.stdout).toBe(code);
  expect(result.stdout).not.toMatch(/private-marker|coupon"|41234/);
  return JSON.parse(result.stdout);
}

it("reports the default Blood seed window only in simple seeded tests", () => {
  const r = repo();
  r.commit({
    "a.blood": readFileSync("examples/blood/coupon_tests.blood", "utf8"),
    "b.blood": [
      '// @skip("private-marker")',
      'let s = r#"@skip("private-marker")"#',
      'test "eight" (seed: u64) { assert seed % 8 < 8 }',
      'test "tape" (seed: u64, mut t: std.Tape) { let n = seed % 24 }',
      "fn f(seed: u64) -> u64 { seed % 24 }",
      '@skip("private-marker")',
      'test "disabled" { assert true }',
    ].join("\n"),
    "src/lib.rt": "#[partial]",
    "ignored.blood": '@skip("private-marker")',
    "missedcase.json": JSON.stringify({ version: 1, exclude: ["ignored.blood"] }),
  });
  expect(run(r.root, 0, "--language", "blood")).toMatchObject({
    scanned: 2,
    language: "blood",
    skipped: [],
    findings: [
      { file: "a.blood", line: 4, signal: "blood-default-seed-range" },
      { file: "b.blood", line: 6, signal: "blood-skip" },
    ],
  });
  expect(run(r.root, 0)).toMatchObject({ scanned: 0, findings: [] });
  r.git("rm", "a.blood");
  r.commit({ "other.blood": "// only" });
  expect(run(r.root, 0, "--language", "blood", "--diff")).toMatchObject({
    scanned: 1,
    findings: [
      { file: "a.blood", line: 1, signal: "blood-fewer-tests" },
      { file: "a.blood", line: 1, signal: "blood-fewer-checks" },
    ],
  });
});

it("distinguishes Rattle contract changes from comments and scopes proof settings to direct rules", () => {
  const r = repo();
  r.commit({
    "src/lib.rt": "#![total]\n#[total]\nfn price() -> u8 ensures { result ≡ 7 } { 7 }",
    "static.rt": "#[partial]",
  });
  r.put(
    "src/lib.rt",
    [
      "/* #[total] /* nested */ ensures { } */",
      "#[partial]",
      "fn price() -> u8 { 7 }",
      'let note = "ensures { private-marker }";',
    ].join("\n"),
  );
  r.put(
    "BUILD.bazel",
    [
      "# rattle_library(proved=False)",
      "other(proved=False)",
      "rattle_binary(name='private-marker', deps=f(proved=False), proved=True)",
      'msg = """rattle_library(proved=False)"""',
      "rattle_library(",
      "  proved = False,",
      ")",
    ].join("\n"),
  );
  const report = run(r.root, 0, "--language", "rattle", "--diff", "--worktree");
  expect(report.findings).toHaveLength(5);
  expect(report).toMatchObject({
    language: "rattle",
    scanned: 2,
    skipped: [],
    findings: expect.arrayContaining([
      { file: "src/lib.rt", line: 1, signal: "rattle-fewer-ensures", fix: expect.any(String) },
      { file: "src/lib.rt", line: 1, signal: "rattle-fewer-total", fix: expect.any(String) },
      {
        file: "src/lib.rt",
        line: 1,
        signal: "rattle-removed-total-default",
        fix: expect.any(String),
      },
      { file: "src/lib.rt", line: 2, signal: "rattle-partial", fix: expect.any(String) },
      { file: "BUILD.bazel", line: 6, signal: "rattle-proofs-disabled", fix: expect.any(String) },
    ]),
  });
});

it("preserves skipped evidence and rejects unknown languages", () => {
  const r = repo();
  r.commit({
    "large.rt": "x".repeat(1024 * 1024 + 1),
    "bad.rt": "/* unclosed",
    "ok.rt": "fn f() {}",
  });
  expect(run(r.root, 2, "--language", "rattle")).toMatchObject({
    scanned: 1,
    skipped: ["bad.rt", "large.rt"],
    findings: [],
    exitCode: 2,
  });
  expect(run(r.root, 2, "--language", "other")).toMatchObject({ exitCode: 2 });
});
