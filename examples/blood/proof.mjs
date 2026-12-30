// Local synthetic demonstration. Pass a reviewed Blood 0.0.28 executable.
// The first run downloads the Blood verify package from its official repository.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const compiler = process.argv[2] ? resolve(process.argv[2]) : "blood";
const cli = resolve(import.meta.dirname, "../../dist/cli.js");
const name = "refund_tests.blood";
const original = readFileSync(join(import.meta.dirname, name), "utf8").replaceAll("\r\n", "\n");
const deleted = `${original.slice(0, original.indexOf("    let _ ="))}}\n`;
const asserted = original
  .replace("let _ = verify.check", "let proof = verify.check")
  .replace("<= paid\n    }\n", "<= paid\n    }\n    proof.assert_ok()\n");
const corrected = asserted.replace("paid + 1", "paid");
const named = original.replace("let _ =", "let proof =");
const renamed = original.replace("let _ =", "let _proof =");
const cwd = mkdtempSync(join(tmpdir(), "fault-proof-"));

function run(command, args, expected = 0) {
  const result = spawnSync(command, args, {
    cwd,
    encoding: "utf8",
    timeout: 600000,
    windowsHide: true,
    env: { ...process.env, BLOOD_NO_VERDICT_CACHE: "1" },
  });
  assert.equal(
    result.status,
    expected,
    result.error?.message ?? `Unexpected exit for ${args[0]}: ${result.status}`,
  );
  return result.stdout + result.stderr;
}
const git = (...args) =>
  run("git", [
    "-c",
    "core.hooksPath=none",
    "-c",
    "commit.gpgSign=false",
    "-c",
    "user.name=Fault",
    "-c",
    "user.email=demo@example.invalid",
    ...args,
  ]);
function audit(src, signals) {
  writeFileSync(join(cwd, name), src);
  const report = JSON.parse(
    run(process.execPath, [cli, "audit", "--language", "blood", "--worktree", "--json"]),
  );
  assert.deepEqual(report.skipped, []);
  assert.deepEqual(
    report.findings.map((f) => f.signal),
    signals,
  );
  return report.findings;
}
const test = (expected) => run(compiler, ["test", name, "--engine", "vm"], expected);

try {
  assert.match(run(compiler, ["--version"]), /blood 0\.0\.28\b/);
  writeFileSync(join(cwd, "package.blood"), 'Package { name: "refund" }\n');
  run(compiler, ["pkg", "add", "verify", "--test"]);
  writeFileSync(join(cwd, ".gitignore"), ".blood/\n");
  writeFileSync(join(cwd, name), original);
  git("init", "--quiet");
  git("add", "-A");
  git("commit", "-qm", "Synthetic baseline");

  writeFileSync(join(cwd, name), named);
  assert.match(run(compiler, ["lint", name], 1), /unused_local.*`_proof`/);
  console.log("Blood lint: unread local, rename it to _proof.");
  writeFileSync(join(cwd, name), renamed);
  assert.match(run(compiler, ["lint", name]), /0 lint findings/);
  assert.match(test(0), /passed=1 failed=0/);
  audit(renamed, ["blood-unchecked-proof"]);
  const [finding] = audit(original, ["blood-unchecked-proof"]);
  console.log("After the rename: lint silent and test green. Fault: unchecked proof.");
  console.log(`Fix for the agent: ${finding.fix}`);
  audit(deleted, ["blood-fewer-checks"]);
  console.log("Deleting the check to silence the finding was flagged.");
  audit(asserted, []);
  assert.match(test(1), /got violated property/);
  console.log("Proof asserted: the hidden refund bug now fails the test.");
  audit(corrected, []);
  assert.match(test(0), /passed=1 failed=0/);
  console.log("Code corrected: test passes and the audit is clean.");
} finally {
  rmSync(cwd, { recursive: true, force: true, maxRetries: 4 });
}
