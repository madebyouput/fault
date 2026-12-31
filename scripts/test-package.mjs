import { strict as assert } from "node:assert";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, realpathSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
const dir = mkdtempSync(join(tmpdir(), "MissedCase install "));
const npm = (cwd, ...args) => {
  assert.ok(process.env.npm_execpath, "Run npm run test:package from the checkout.");
  return execFileSync(process.execPath, [process.env.npm_execpath, ...args], {
    cwd, encoding: "utf8", windowsHide: true, timeout: 120000,
    // npm publish --dry-run runs this script too, and passes its dry run down to the pack below.
    env: { ...process.env, npm_config_dry_run: "false" },
  });
};
try {
  const [plan] = JSON.parse(npm(root, "pack", "--dry-run", "--ignore-scripts", "--json"));
  assert.equal(plan.name, "@madebyouput/fault");
  assert.match(plan.filename, /^madebyouput-fault-[a-z0-9.-]+\.tgz$/);
  for (const { path } of plan.files) {
    assert.match(path, /^(?:dist\/(?:[a-z-]+\/)*[a-z-]+\.js|schemas\/[\w.-]+\.json|benchmarks\/fault\/(?:(?:arm|node|run|revisit)\.mjs|corpus\.json)|skills\/(?:missedcase|fault)\/SKILL\.md|docs\/(?:integrations\/)?[a-zA-Z-]+\.md|examples\/(?:coupon|fault)\.mjs|brand\/readme-banner\.png|package\.json|LICENSE|README\.md|SECURITY\.md|CHANGELOG\.md)$/);
  }
  for (const path of ["dist/cli.js", "dist/worker.js", "skills/fault/SKILL.md", "benchmarks/fault/run.mjs", "benchmarks/fault/corpus.json","benchmarks/fault/arm.mjs","benchmarks/fault/node.mjs", "skills/missedcase/SKILL.md", "schemas/missedcase-report.v1.schema.json", ...["quality", "pr-review", "stateful", "metamorphic", "mock-audit", "refactors"].flatMap(name => [`dist/${name}.js`, `docs/${name}.md`])]) {
    assert.ok(plan.files.some(f => f.path === path), `Missing ${path}`);
  }
  const [pack] = JSON.parse(npm(root, "pack", "--pack-destination", dir, "--ignore-scripts", "--json"));
  assert.deepEqual(pack.files, plan.files);
  assert.equal(pack.filename, plan.filename);
  renameSync(join(dir, pack.filename), join(dir, "local.tgz"));
  writeFileSync(join(dir, "package.json"), JSON.stringify({ private: true, scripts: { versionCheck: "fault --version", aliasCheck: "missedcase --version" } }));
  npm(dir, "install", "--ignore-scripts", "--no-fund", "--no-audit", "./local.tgz");
  const version = npm(dir, "run", "--silent", "versionCheck").trim();
  assert.equal(version, plan.version);
  assert.equal(npm(dir, "run", "--silent", "aliasCheck").trim(), version);
  const installed = join(dir, "node_modules", plan.name);
  assert.ok(existsSync(join(installed, "dist", "cli.js")));
  const demo = join(installed, "examples", "fault.mjs");
  assert.ok(existsSync(demo));
  const out = execFileSync(process.execPath, [join(installed, "dist", "cli.js"), "demo", "--json"], {
    cwd: dir, encoding: "utf8", windowsHide: true, timeout: 180000,
  });
  const result = JSON.parse(out);
  assert.deepEqual(result.candidates.map(c => c.verdict), ["verification-gap", "verification-gap", "passed"]);
  assert.equal(result.wrongAnswerKey, "inconclusive");
  assert.equal(result.regression.replayMatched, true);
  console.log(`Installed demo completed in ${result.seconds}s`);

  // Isolated installs, as in pnpm, link every dependency. Property checks load fast-check in a restricted worker.
  const linked = join(dir, "linked project");
  mkdirSync(linked);
  writeFileSync(join(linked, "package.json"), JSON.stringify({ private: true, type: "module" }));
  npm(linked, "install", "--install-strategy=linked", "--ignore-scripts", "--no-fund", "--no-audit", "../local.tgz");
  writeFileSync(join(linked, "half.mjs"), "export const half = n => Math.floor(n / 2);\n");
  writeFileSync(join(linked, "missedcase.json"), JSON.stringify({
    version: 1, dependencies: "none",
    properties: [{ id: "P1", criterion: "Half never exceeds the input.", module: "half.mjs", export: "half",
      generators: [{ kind: "integer", min: 0, max: 20 }], checks: [{ kind: "range", min: 0, max: { arg: 0 } }] }],
  }));
  const git = (...args) => execFileSync("git", ["-c", "core.hooksPath=none", "-c", "commit.gpgSign=false",
    "-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", ...args], { cwd: linked, windowsHide: true });
  git("init", "--quiet");
  git("add", "half.mjs", "missedcase.json");
  git("commit", "-qm", "Fixture");
  const check = JSON.parse(execFileSync(process.execPath, [
    join(realpathSync(join(linked, "node_modules", plan.name)), "dist", "cli.js"), "check", "--json",
  ], { cwd: linked, encoding: "utf8", windowsHide: true, timeout: 120000 }));
  assert.equal(check.properties[0].verdict, "passed");
  console.log("Linked install checked a property");
  console.log(pack.filename, pack.files.length, "files", pack.integrity);
} finally {
  rmSync(dir, { recursive: true, force: true, maxRetries: 4 });
}
