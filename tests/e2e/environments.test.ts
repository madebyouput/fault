import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  rmSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { expect, it, vi } from "vitest";
import { Budget, limitsFor } from "../../src/budget.js";
import { init, matches } from "../../src/config.js";
import { committed } from "../../src/git.js";
import { runNode, withCopy } from "../../src/isolation.js";
import { assertPublicData, installedManifest } from "../../src/safety.js";
import { repo } from "../repository.js";

function cli(cwd: string, args: string[], input = "") {
  const env = { ...process.env };
  // Agent shells may define this and hide the Windows lookup order.
  for (const key of Object.keys(env))
    if (key.toLowerCase() === "nodefaultcurrentdirectoryinexepath") delete env[key];
  delete env.MISSEDCASE_ACTIVE;
  return spawnSync(process.execPath, [resolve("dist/cli.js"), ...args], {
    cwd,
    encoding: "utf8",
    env,
    input,
    timeout: 50000,
    windowsHide: true,
  });
}
const plan = (module: string, extra = {}) =>
  JSON.stringify({
    version: 1,
    dependencies: "none",
    suite: {
      runner: "probe",
      tests: [{ id: "low", module, export: "ok", args: [1], expected: true }],
    },
    cases: [
      {
        id: "C1",
        criterion: "Accept through 18.",
        module,
        export: "ok",
        args: [18],
        expected: true,
        control: { args: [19], expected: false },
      },
    ],
    ...extra,
  });

it("accepts ordinary paths that resemble tokens or home directories", () => {
  for (const text of [
    "src/users/service.ts",
    "app/home/page.tsx",
    "src/components/Home/Hero.tsx",
    "src/task-assignment-rules.ts",
    "src/risk-assessment-score.ts",
  ])
    expect(() => assertPublicData([text]), text).not.toThrow();
  for (const text of [
    "/home/example/app",
    "cwd=/Users/example/x",
    "file:///Users/example/x.ts",
    `ghp_${"a".repeat(24)}`,
    `key sk-proj-${"a".repeat(24)}`,
  ])
    expect(() => assertPublicData([text]), text).toThrow(/private/);
});

it("completes a check on a module under src/users", () => {
  const r = repo();
  const module = "src/users/limit.mjs";
  r.commit({ [module]: "export const ok = (h) => h < 18;" });
  r.commit({ [module]: "export const ok = (h) => h <= 18;", "missedcase.json": plan(module) });
  const result = cli(r.root, ["check", "--diff", "--json"]);
  expect(result.status, result.stdout).toBe(0);
  expect(JSON.parse(result.stdout).cases[0].verdict).toBe("verified-fix");
});

it.runIf(process.platform === "win32")("never runs a git.exe planted in the checkout", () => {
  const r = repo();
  r.commit({ "a.test.mjs": "assert.equal(a, 1)" });
  copyFileSync(process.execPath, join(r.root, "git.exe"));
  const result = cli(r.root, ["audit", "--json"]);
  expect(result.status, result.stdout).toBe(0);
});

it("finds node tests under bracketed route directories", () => {
  const r = repo();
  const test = "app/[id]/limit.test.mjs";
  r.commit({
    "app/[id]/limit.mjs": "export const ok = (h) => h <= 18;",
    [test]: `import test from "node:test"; import assert from "node:assert/strict";
import { ok } from "./limit.mjs"; test("late", () => assert.equal(ok(19), false));`,
    "missedcase.json": JSON.stringify({
      version: 1,
      suite: { runner: "node", files: ["**/*.test.mjs"] },
    }),
  });
  const report = JSON.parse(cli(r.root, ["check", "--max-mutants", "0", "--json"]).stdout);
  expect(report.baseline).toMatchObject({ status: "passed" });
});

it("replaces a hook lock left by a killed process and respects a recent one", () => {
  const r = repo();
  const module = "limit.mjs";
  r.commit({ [module]: "export const ok = (h) => h <= 18;" });
  r.commit({ [module]: "export const ok = (h) => h < 18;", "missedcase.json": plan(module) });
  const lock = join(r.root, ".missedcase/hook.lock");
  mkdirSync(join(r.root, ".missedcase"));
  writeFileSync(lock, "other");
  r.put(module, "export const ok = (h) => h < 17;");
  const event = JSON.stringify({ hook_event_name: "Stop", stop_hook_active: false });
  expect(JSON.parse(cli(r.root, ["hook"], event).stdout)).toEqual({});
  const old = new Date(Date.now() - 3_600_000);
  utimesSync(lock, old, old);
  expect(JSON.parse(cli(r.root, ["hook"], event).stdout).systemMessage).toMatch(/ouput fault_/);
  expect(existsSync(lock)).toBe(false);
});

it("reads a linked runner manifest only inside the project's node_modules", () => {
  const r = repo();
  r.put("node_modules/.pnpm/vitest@5/node_modules/vitest/package.json", '{"version":"5.0.0"}');
  r.put("outside/jest/package.json", '{"version":"30.0.0"}');
  const link = (target: string, name: string) =>
    symlinkSync(join(r.root, target), join(r.root, "node_modules", name), "junction");
  link("node_modules/.pnpm/vitest@5/node_modules/vitest", "vitest");
  link("outside/jest", "jest");
  expect(installedManifest(r.root, "vitest")).toEqual({ version: "5.0.0" });
  expect(() => installedManifest(r.root, "jest")).toThrow(/outside/);
  expect(installedManifest(r.root, "absent")).toBeNull();
});

it("tests workspace packages from the commit instead of the checkout", () => {
  const r = repo();
  const suite = (imported: string) => `import test from "node:test";
import assert from "node:assert/strict"; import { ok } from "${imported}";
import { limit } from "installed"; test("late", () => assert.equal(ok(limit), true));`;
  const manifest = (name: string) =>
    JSON.stringify({ name, version: "1.0.0", type: "module", exports: "./index.mjs" });
  r.commit({
    "packages/rule/package.json": manifest("@acme/rule"),
    "packages/rule/index.mjs": "export const ok = (h) => h < 18;",
    "packages/app/late.test.mjs": suite("@acme/rule"),
    "missedcase.json": JSON.stringify({
      version: 1,
      suite: { runner: "node", files: ["packages/app/*.test.mjs"] },
    }),
  });
  r.put("node_modules/installed/package.json", manifest("installed"));
  r.put("node_modules/installed/index.mjs", "export { limit } from '@nested/limit';");
  // Installed packages keep resolving their own dependencies from the shared folder.
  r.put("node_modules/@nested/limit/package.json", manifest("@nested/limit"));
  r.put("node_modules/@nested/limit/index.mjs", "export const limit = 18;");
  mkdirSync(join(r.root, "node_modules/@acme"), { recursive: true });
  symlinkSync(join(r.root, "packages/rule"), join(r.root, "node_modules/@acme/rule"), "junction");
  // The checkout already has the fix. The commit under review does not.
  r.put("packages/rule/index.mjs", "export const ok = (h) => h <= 18;");
  const check = () =>
    JSON.parse(cli(r.root, ["check", "--max-mutants", "0", "--json"]).stdout).baseline.status;
  expect(check()).toBe("failed");
  r.commit({ "packages/rule/index.mjs": "export const ok = (h) => h <= 18;" });
  r.put("packages/rule/index.mjs", "export const ok = () => false;");
  expect(check()).toBe("passed");
  expect(existsSync(join(r.root, "packages/rule/index.mjs"))).toBe(true);
  expect(existsSync(join(r.root, "node_modules/installed/index.mjs"))).toBe(true);
});

it("names the missing Git setup instead of a failed subcommand", () => {
  const r = repo();
  const error = (cwd: string, ...args: string[]) =>
    JSON.parse(cli(cwd, [...args, "--json"]).stdout).error;
  expect(error(r.root, "audit")).toMatch(/no commits yet/);
  r.commit({ "packages/a/a.mjs": "1" });
  expect(error(r.root, "audit", "--base", "absent")).toMatch(/Cannot find revision absent/);
  expect(error(join(r.root, "packages/a"), "init")).toMatch(/repository root/);
  expect(existsSync(join(r.root, "packages/a/missedcase.json"))).toBe(false);
  rmSync(join(r.root, ".git"), { recursive: true, force: true });
  expect(error(r.root, "init")).toMatch(/not a Git repository/);
});

it("starts from the test names each runner finds by itself", () => {
  const r = repo();
  const files = (manifest: object) => {
    rmSync(join(r.root, "missedcase.json"), { force: true });
    r.put("package.json", JSON.stringify(manifest));
    return init(r.root).suite.files;
  };
  expect(matches("src/__tests__/coupon.js", files({ devDependencies: { jest: "30" } }))).toBe(true);
  const node = files({});
  expect(matches("coupon_test.mjs", node)).toBe(true);
  expect(matches("src/latest.mjs", node)).toBe(false);
  expect(matches("src/__tests__/coupon.js", files({ devDependencies: { vitest: "5" } }))).toBe(
    false,
  );
});

it("stops tests and removes the snapshot copy when interrupted", async () => {
  const r = repo();
  const head = r.commit({ "wait.mjs": "setInterval(() => {}, 1000); console.log('up');" });
  const before = new Set(process.listeners("SIGINT"));
  const exit = vi.spyOn(process, "exit").mockImplementation((() => undefined) as never);
  let folder = "";
  try {
    await withCopy(r.root, committed(r.root, head), new Map(), "none", async (cwd) => {
      folder = cwd;
      const child = runNode(cwd, ["wait.mjs"], new Budget(limitsFor("quick")), 1);
      await new Promise((done) => setTimeout(done, 1000));
      const added = process.listeners("SIGINT").filter((listener) => !before.has(listener));
      expect(added).toHaveLength(1);
      added[0]?.("SIGINT");
      expect((await child).code).not.toBe(0);
    });
    expect(exit).toHaveBeenCalledWith(130);
    expect(existsSync(folder)).toBe(false);
    expect(process.listeners("SIGINT")).toHaveLength(before.size);
  } finally {
    exit.mockRestore();
  }
});

it.runIf(process.platform === "win32")(
  "keeps a completed result when a leftover process blocks cleanup",
  async () => {
    const r = repo();
    const head = r.commit({ "a.mjs": "1" });
    const warn = vi.spyOn(process.stderr, "write").mockReturnValue(true);
    let pid = 0;
    try {
      const value = await withCopy(
        r.root,
        committed(r.root, head),
        new Map(),
        "none",
        async (cwd) => {
          const { spawn } = await import("node:child_process");
          const child = spawn(process.execPath, ["-e", "setTimeout(() => {}, 20000)"], {
            cwd,
            stdio: "ignore",
          });
          pid = child.pid ?? 0;
          await new Promise((done) => setTimeout(done, 500));
          return "kept";
        },
      );
      expect(value).toBe("kept");
      expect(warn).toHaveBeenCalledWith(expect.stringMatching(/temporary copy/));
    } finally {
      warn.mockRestore();
      if (pid) process.kill(pid);
    }
  },
);

it("prints the verifier's own error in the GitHub Action", () => {
  const r = repo();
  r.commit({ "missedcase.json": '{"version":1,"unknown":true}' });
  mkdirSync(join(r.root, "node_modules/@madebyouput"), { recursive: true });
  symlinkSync(resolve("."), join(r.root, "node_modules/@madebyouput/fault"), "junction");
  const direct = JSON.parse(cli(r.root, ["check", "--json"]).stdout);
  const child = spawnSync(process.execPath, [resolve("scripts/action.mjs")], {
    cwd: r.root,
    encoding: "utf8",
    env: {
      ...process.env,
      GITHUB_OUTPUT: join(r.root, "out"),
      GITHUB_STEP_SUMMARY: join(r.root, "summary"),
    },
    windowsHide: true,
  });
  expect(child.status).not.toBe(0);
  expect(direct.error).toBeTruthy();
  expect(child.stderr).toContain(direct.error);
});
