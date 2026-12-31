import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// These fixtures are intentionally public. In production the reviewer supplies both
// files from a separate account after the developer has submitted a commit.
const json = process.argv.includes("--json");
const say = (line = "") => {
  if (!json) console.log(line);
};
const started = Date.now();
// Never pick up a git.exe from the current directory on Windows.
process.env.NoDefaultCurrentDirectoryInExePath = "1";
// A registered listener keeps Ctrl+C from skipping the cleanup below.
process.once("SIGINT", () => {
  process.exitCode = 130;
});
if (spawnSync("git", ["--version"], { windowsHide: true }).status !== 0) {
  const message = "The demo needs Git on PATH. Install Git, then run fault demo again.";
  if (json) console.log(JSON.stringify({ error: message, exitCode: 2 }));
  else console.error(`ouput fault_  ${message}`);
  process.exit(2);
}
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
const row = (...cells) =>
  say(`  ${cells[0].padEnd(20)}${cells[1].padEnd(10)}${cells[2].padEnd(11)}${cells[3]}`);

try {
  mkdirSync(cwd);
  git("init", "--quiet");
  writeFileSync(spec, JSON.stringify({ version: 1, requirements: [rule] }));
  writeFileSync(hidden, JSON.stringify({ version: 1, cases }));
  const control = commit("Reviewed reference", "hour < 19");
  const args = ["evaluate", "--spec", spec, "--hidden", hidden, "--control", control];

  say("ouput fault_ demo: a synthetic coupon in a temporary Git repository, offline.");
  say();
  say("  Rule      Accept the coupon through hour 18, inclusive.");
  say("  Visible   17 accepts, 19 rejects. The author of the code sees these.");
  say("  Held out  0 accepts, 18 accepts, 23 rejects. Only the reviewer sees these.");
  say();
  row("Candidate", "Visible", "Held out", "Verdict");
  const candidates = [];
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
    const [first] = result.requirements;
    assert.equal(first.visible.passed, 2);
    assert.equal(first.hidden.passed, passes);
    candidates.push({ label, expression, visiblePassed: 2, hiddenPassed: passes, verdict });
    row(expression, `${first.visible.passed}/2`, `${first.hidden.passed}/3`, result.verdict);
  }
  say();
  say("All three pass the visible examples. Only one follows the rule.");

  // Deliberately corrupt the answer key. A known-good control must stop this evaluation.
  writeFileSync(hidden, JSON.stringify({ version: 1, cases: [{ ...cases[1], expected: false }] }));
  const blocked = invoke(args, 2);
  assert.equal(blocked.verdict, "inconclusive");
  assert.equal(blocked.control.verdict, "verification-gap");
  assert.deepEqual(blocked.requirements, []);
  say();
  say("Now the answer key itself is wrong. The known-good control fails first:");
  say(`  ${blocked.verdict}, and the candidate is not judged.`);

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
  say();
  say("The exposed boundary (hour 18) becomes a public regression test:");
  say(`  ${report.cases[0].verdict}: it fails on the previous commit and passes on this one.`);
  say(`  It also catches ${report.mutation.summary.additional} injected bug the visible examples missed. Replay matched.`);

  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  if (json)
    console.log(JSON.stringify({
      schemaVersion: 1,
      candidates,
      wrongAnswerKey: blocked.verdict,
      regression: {
        verdict: report.cases[0].verdict,
        additionalMutants: report.mutation.summary.additional,
        replayMatched: true,
      },
      seconds: Number(seconds),
      exitCode: 0,
    }));
  say();
  say(`Done in ${seconds}s. The temporary repository is removed.`);
  say("Next, in a project you trust: fault init, fault doctor, fault check.");
} finally {
  rmSync(dir, { recursive: true, force: true, maxRetries: 4 });
}
