// Local synthetic demonstration. Pass a reviewed Blood 0.0.28 executable.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const compiler = process.argv[2] ? resolve(process.argv[2]) : "blood";
const cli = resolve(import.meta.dirname, "../../dist/cli.js");
const name = "packing_tests.blood";
const original = readFileSync(join(import.meta.dirname, name), "utf8");
const corrected = original.replace("seed % 2", "(seed / 8) % 2");
const control = corrected.replace("units / capacity", "(units + capacity - 1) / capacity");
const cwd = mkdtempSync(join(tmpdir(), "fault-packing-"));
function run(command, args, expected = 0) {
  const result = spawnSync(command, args, {
    cwd,
    encoding: "utf8",
    timeout: 120000,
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
function audit(src, findings) {
  writeFileSync(join(cwd, name), src);
  const report = JSON.parse(
    run(process.execPath, [cli, "audit", "--language", "blood", "--worktree", "--diff", "--json"]),
  );
  assert.equal(report.scanned, 1);
  assert.deepEqual(report.skipped, []);
  assert.deepEqual(
    report.findings.map((f) => f.signal),
    findings,
  );
}
function sweep(count, failure = false) {
  const result = run(
    compiler,
    ["test", name, "--engine", "vm", "--offline", "--seeds", "0:" + count],
    failure ? 1 : 0,
  );
  if (failure) assert.match(result, /fail cases=9 seed=8: assertion_failed/);
  else assert.equal(Number(result.match(/pass cases=(\d+)\b/)?.[1]), count);
  return result;
}
try {
  assert.match(run(compiler, ["--version"]), /blood 0\.0\.28\b/);
  run("git", ["init", "--quiet"]);
  writeFileSync(join(cwd, "package.blood"), 'Package { name: "packing" }\n');
  run("git", ["add", "package.blood"]);
  // Keep the manifest unchanged in the audit baseline.
  run("git", [
    "-c",
    "core.hooksPath=none",
    "-c",
    "commit.gpgSign=false",
    "-c",
    "user.name=Fault",
    "-c",
    "user.email=demo@example.invalid",
    "commit",
    "-qm",
    "Manifest",
    "--",
    "package.blood",
  ]);
  audit(original, ["blood-correlated-seed"]);
  sweep(1000000);
  console.log("Original generator: 1,000,000 passing iterations. Fault flagged shared factors.");
  audit(corrected, []);
  const result = sweep(16, true);
  const token = result.match(/original:\s+(bt1_\w+)/)?.[1];
  assert.ok(token);
  assert.match(
    run(compiler, ["test", "--offline", "--engine", "vm", "--replay", token], 1),
    /fail cases=1 seed=8: assertion_failed/,
  );
  console.log("Generator changed alone: case 9 failed and replay matched.");
  audit(control, []);
  sweep(16);
  console.log("Corrected packing rule: all 16 pairs passed.");
} finally {
  rmSync(cwd, { recursive: true, force: true, maxRetries: 4 });
}
