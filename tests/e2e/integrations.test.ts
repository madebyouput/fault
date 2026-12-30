import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, symlinkSync } from "node:fs";
import { join, resolve } from "node:path";
import { Ajv } from "ajv";
import { expect, it } from "vitest";
import { repo } from "../repository.js";

function inspect(root: string, args: object) {
  const input = [
    {
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2025-06-18",
        clientInfo: { name: "test", version: "1" },
        capabilities: {},
      },
    },
    { method: "notifications/initialized" },
    { id: 2, method: "tools/list" },
    { id: 3, method: "tools/call", params: { name: "missedcase_report", arguments: args } },
  ]
    .map((value) => JSON.stringify({ jsonrpc: "2.0", ...value }))
    .join("\n");
  const child = spawnSync(process.execPath, [resolve("dist/cli.js"), "mcp"], {
    cwd: root,
    input,
    encoding: "utf8",
    windowsHide: true,
  });
  expect(child.status).toBe(0);
  const [hello, list, call] = child.stdout
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line));
  expect(hello.result.serverInfo.name).toBe("missedcase");
  expect(list.result.tools).toHaveLength(1);
  const [tool] = list.result.tools;
  expect(tool.name).toBe("missedcase_report");
  expect(tool.annotations).toEqual({ readOnlyHint: true, openWorldHint: false });
  if (call.result && !call.result.isError) {
    const validate = new Ajv().compile(tool.outputSchema);
    expect(validate(call.result.structuredContent)).toBe(true);
    expect(JSON.parse(call.result.content[0].text)).toEqual(call.result.structuredContent);
  }
  return call;
}

it("bounds the read-only MCP summary and redacts inputs and malformed evidence", () => {
  const r = repo();
  const revision = r.commit({
    "public.mjs": "export const accept = () => true",
    "missedcase.json": JSON.stringify({
      version: 1,
      dependencies: "none",
      limits: { maxProcesses: 1 },
      cases: Array.from({ length: 51 }, (_, i) => ({
        id: `sample-${i}`,
        module: "public.mjs",
        export: "accept",
        criterion: "Synthetic marker",
        args: ["sample-value"],
        expected: true,
        control: { args: ["ordinary-value"], expected: true },
      })),
    }),
  });
  const run = spawnSync(process.execPath, [resolve("dist/cli.js"), "check", "--json"], {
    cwd: r.root,
    encoding: "utf8",
    windowsHide: true,
  });
  expect(run.status).toBe(2);
  const { id } = JSON.parse(run.stdout);
  const response = inspect(r.root, { id });
  expect(response.result.structuredContent).toMatchObject({
    schemaVersion: 1,
    id,
    revision,
    exitCode: 2,
    partial: true,
    omittedCases: 1,
  });
  expect(response.result.structuredContent.cases).toHaveLength(50);
  expect(response.result.structuredContent.cases[0]).toEqual({
    id: "sample-0",
    verdict: "inconclusive",
  });
  expect(response.result.content[0].text).not.toMatch(
    /Synthetic marker|sample-value|ordinary-value|public.mjs/,
  );
  expect(inspect(r.root, { id, hidden: "unused" }).error.code).toBe(-32602);
  r.put(".missedcase/missedcase-report.json", "synthetic-malformed");
  const invalid = inspect(r.root, {});
  expect(invalid.result.isError).toBe(true);
  expect(JSON.stringify(invalid)).not.toContain("synthetic-malformed");
});

it.each(["@madebyouput/fault", "missedcase"])("reads public CI evidence from %s", (name) => {
  const r = repo();
  r.commit({
    "limit.mjs": "export const accept = x => x <= 18",
    "missedcase.json": JSON.stringify({
      version: 1,
      dependencies: "none",
      limits: { repetitions: 2, maxMutants: 1 },
      suite: {
        runner: "probe",
        tests: [{ id: "early", module: "limit.mjs", export: "accept", args: [17], expected: true }],
      },
    }),
  });
  mkdirSync(join(r.root, "node_modules", "@madebyouput"), { recursive: true });
  symlinkSync(resolve("."), join(r.root, "node_modules", name), "junction");
  if (name !== "missedcase") r.put("node_modules/missedcase/dist/cli.js", "process.exit(3)");
  const output = join(r.root, "outputs");
  const summary = join(r.root, "summary");
  const child = spawnSync(process.execPath, [resolve("scripts/action.mjs")], {
    cwd: r.root,
    encoding: "utf8",
    windowsHide: true,
    env: {
      ...process.env,
      GITHUB_OUTPUT: output,
      GITHUB_STEP_SUMMARY: summary,
      MC_MIN_SCORE: "100",
      MC_CONFIG: "missedcase.json",
      MC_PROFILE: "quick",
      MC_SCAN: "false",
      MC_BASE: "",
    },
  });
  expect(child.status).toBe(0);
  const result = inspect(r.root, {}).result.structuredContent;
  expect(result).toMatchObject({
    schemaVersion: 1,
    status: "failed",
    exitCode: 1,
    summary: { survived: 1 },
  });
  expect(result.findings).toEqual([{ file: "limit.mjs", line: 1, column: 30, status: "survived" }]);
  expect(readFileSync(output, "utf8")).toBe(`run-id=${result.id}\nexit-code=1\n`);
  expect(readFileSync(summary, "utf8")).toContain(result.id);
  expect(child.stdout).not.toContain("accept");
});

it("keeps malformed verifier output out of CI logs", () => {
  const r = repo();
  r.put("node_modules/@madebyouput/fault/dist/cli.js", 'console.log("synthetic-malformed")');
  const child = spawnSync(process.execPath, [resolve("scripts/action.mjs")], {
    cwd: r.root,
    encoding: "utf8",
    windowsHide: true,
    env: {
      ...process.env,
      GITHUB_OUTPUT: join(r.root, "outputs"),
      GITHUB_STEP_SUMMARY: join(r.root, "summary"),
    },
  });
  expect(child.status).toBe(1);
  expect(child.stderr).toContain("Invalid evidence JSON");
  expect(child.stdout + child.stderr).not.toContain("synthetic-malformed");
});
