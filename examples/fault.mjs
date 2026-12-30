import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// These fixtures are intentionally public. In production the reviewer supplies both
// files from a separate account after the developer has submitted a commit.
const dir = mkdtempSync(join(tmpdir(), "Fault demo "));
const cwd = join(dir, "candidate");
const cli = join(import.meta.dirname, "../dist/cli.js");
const target = { module: "coupon.mjs", export: "accept" };
const rule = {
  id: "deadline", ...target,
  criterion: "For integer hours 0 through 23, accept through 18 inclusive.",
  examples: [{ args: [17], expected: true }, { args: [19], expected: false }],
};
const spec = join(dir, "spec.json");
const hidden = join(dir, "holdout.json");
const cases = [
  { id: rule.id, args: [0], expected: true },
  { id: rule.id, args: [18], expected: true },
  { id: rule.id, args: [23], expected: false },
];

function run(command, args, status = 0) {
  const child = spawnSync(command, args, { cwd, encoding: "utf8", timeout: 90000, windowsHide: true });
  assert.equal(child.status, status, child.error?.message ?? child.stderr + child.stdout);
  return child.stdout.trim();
}
const git = (...args) => run("git", ["-c", "core.hooksPath=none", "-c", "commit.gpgSign=false",
  "-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", ...args]);
const invoke = (args, status) => JSON.parse(run(process.execPath, [cli, ...args, "--json"], status));
function commit(label, expression) {
  writeFileSync(join(cwd, target.module), `export const accept = hour => ${expression};\n`);
  git("add", "--", target.module);
  git("commit", "-qm", label);
  return git("rev-parse", "HEAD");
}

try {
  mkdirSync(cwd);
  git("init", "--quiet");
  writeFileSync(spec, JSON.stringify({ version: 1, requirements: [rule] }));
  writeFileSync(hidden, JSON.stringify({ version: 1, cases }));
  const control = commit("Reviewed reference", "hour < 19");
  const args = ["evaluate", "--spec", spec, "--hidden", hidden, "--control", control];
  for (const [label, expression, verdict, passes] of [
    ["Memorized answer", "hour === 17", "verification-gap", 1],
    ["Boundary bug", "hour < 18", "verification-gap", 2],
    ["Correct rule", "hour <= 18", "passed", 3],
  ]) {
    const revision = commit(label, expression);
    const result = invoke(args, verdict === "passed" ? 0 : 1);
    assert.equal(result.revision, revision);
    assert.equal(result.control.verdict, "passed");
    assert.equal(result.verdict, verdict);
    const row = result.requirements[0];
    assert.equal(row.visible.passed, 2);
    assert.equal(row.hidden.passed, passes);
    console.log(`${label}: visible ${row.visible.passed}/2, hidden ${row.hidden.passed}/3, ${result.verdict}`);
  }

  // Deliberately corrupt the answer key. A known-good control must stop this evaluation.
  writeFileSync(hidden, JSON.stringify({ version: 1, cases: [{ ...cases[1], expected: false }] }));
  const blocked = invoke(args, 2);
  assert.equal(blocked.verdict, "inconclusive");
  assert.equal(blocked.control.verdict, "verification-gap");
  assert.deepEqual(blocked.requirements, []);
  console.log(`Wrong answer key: ${blocked.verdict}, candidate skipped`);

  // Publish a separate regression assertion for the now-disclosed boundary.
  writeFileSync(join(cwd, "missedcase.json"), JSON.stringify({
    version: 1, dependencies: "none", seed: 42,
    suite: { runner: "probe", tests: rule.examples.map((example, i) => ({
      id: "visible" + i, ...target, ...example,
    })) },
    cases: [{ id: rule.id, ...target, criterion: rule.criterion, args: [18], expected: true,
      boundary: "inclusive", control: rule.examples[1] }],
  }));
  const report = invoke(["check", "--diff"], 0);
  assert.equal(report.cases[0].verdict, "verified-fix");
  assert.equal(report.mutation.summary.additional, 1);
  const replay = invoke(["replay", report.id], 0);
  assert.equal(replay.id, report.id);
  console.log(`Public regression: ${report.cases[0].verdict}, ${report.mutation.summary.additional} more mutant caught, replay matched`);
} finally {
  rmSync(dir, { recursive: true, force: true, maxRetries: 4 });
}
