import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { resolve } from "node:path";
import { Ajv } from "ajv";
import { expect, it } from "vitest";
import { repo } from "../repository.js";

const cli = resolve("dist/cli.js");
const prefix = "io.modelcontextprotocol/";
const tools = ["missedcase_report", "fault_explain", "fault_compare", "fault_insights"];

function run(root: string, ...args: string[]) {
  return spawnSync(process.execPath, [cli, ...args], {
    cwd: root,
    encoding: "utf8",
    windowsHide: true,
  });
}
/** Send raw lines. Every reply must be one JSON value per line and stdin EOF must end the process. */
function exchange(root: string, lines: (object | string)[]) {
  const child = spawnSync(process.execPath, [cli, "mcp"], {
    cwd: root,
    input: lines.map((v) => `${typeof v === "string" ? v : JSON.stringify(v)}\n`).join(""),
    encoding: "utf8",
    windowsHide: true,
    timeout: 60_000,
  });
  expect(child.status).toBe(0);
  expect(child.stderr).toBe("");
  return child.stdout
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}
function rpc(id: number | string, method: string, params?: object) {
  return { jsonrpc: "2.0", id, method, ...(params ? { params } : {}) };
}
function modern(id: number | string, method: string, params: object = {}, version = "2026-07-28") {
  const _meta = { [`${prefix}protocolVersion`]: version, [`${prefix}clientCapabilities`]: {} };
  return rpc(id, method, { ...params, _meta });
}
function initialize(protocolVersion: string) {
  return [
    rpc("init", "initialize", {
      protocolVersion,
      capabilities: {},
      clientInfo: { name: "test", version: "1" },
    }),
    { jsonrpc: "2.0", method: "notifications/initialized" },
  ];
}
function project() {
  const r = repo();
  r.commit({ "limit.mjs": "export const accept = age => age <= 18" });
  r.commit({
    "missedcase.json": JSON.stringify({
      version: 1,
      dependencies: "none",
      limits: { repetitions: 2, maxMutants: 1 },
      suite: {
        runner: "probe",
        tests: [{ id: "early", module: "limit.mjs", export: "accept", args: [17], expected: true }],
      },
      cases: [
        {
          id: "deadline",
          module: "limit.mjs",
          export: "accept",
          criterion: "Synthetic marker",
          args: [987654],
          expected: true,
          control: { args: [123456], expected: false },
        },
      ],
    }),
  });
  const check = run(r.root, "check", "--json");
  expect(check.status).toBe(1);
  return { ...r, id: JSON.parse(check.stdout).id as string };
}

it("serves 2026-07-28 requests statelessly without a handshake", () => {
  const r = repo();
  const [list, discover, listen, unknown, removed] = exchange(r.root, [
    modern("a", "tools/list"),
    modern("b", "server/discover"),
    modern("c", "subscriptions/listen", { notifications: { toolsListChanged: true } }),
    { ...modern("x", "notifications/cancelled", { requestId: "c" }), id: undefined },
    modern("d", "tools/call", { name: "fault_check", arguments: {} }),
    modern("e", "ping"),
  ]);
  for (const reply of [list, discover])
    expect(reply.result).toMatchObject({
      resultType: "complete",
      ttlMs: expect.any(Number),
      cacheScope: "public",
      _meta: { [`${prefix}serverInfo`]: { name: "missedcase", version: expect.any(String) } },
    });
  expect(list.id).toBe("a");
  expect(list.result.tools.map((t: { name: string }) => t.name)).toEqual(tools);
  for (const tool of list.result.tools)
    expect(tool.annotations).toEqual({ readOnlyHint: true, openWorldHint: false });
  expect(discover.result).toMatchObject({
    supportedVersions: ["2026-07-28"],
    capabilities: { tools: {} },
  });
  expect(listen).toEqual({
    jsonrpc: "2.0",
    method: "notifications/subscriptions/acknowledged",
    params: { _meta: { [`${prefix}subscriptionId`]: "c" }, notifications: {} },
  });
  expect(unknown.error.code).toBe(-32602);
  expect(removed.error.code).toBe(-32601);
});

it("rejects unsupported versions and incomplete request metadata", () => {
  const r = repo();
  const replies = exchange(r.root, [
    modern(1, "server/discover", {}, "2099-01-01"),
    modern(2, "tools/list", {}, "2025-06-18"),
    rpc(3, "tools/list", { _meta: { [`${prefix}protocolVersion`]: "2026-07-28" } }),
    rpc(4, "tools/list", { _meta: { [`${prefix}protocolVersion`]: 7 } }),
    rpc(5, "tools/list"),
    rpc(6, "server/discover"),
    modern(7, "subscriptions/listen"),
    modern(8, "tools/call", { name: 1 }),
  ]);
  expect(replies.map((v) => [v.id, v.error.code])).toEqual([
    [1, -32022],
    [2, -32022],
    [3, -32602],
    [4, -32602],
    [5, -32602],
    [6, -32602],
    [7, -32602],
    [8, -32602],
  ]);
  expect(replies[0].error.data).toEqual({ supported: ["2026-07-28"], requested: "2099-01-01" });
});

it.each([
  ["2025-11-25", "2025-11-25"],
  ["2025-06-18", "2025-06-18"],
  ["2025-03-26", "2025-03-26"],
  ["2024-11-05", "2024-11-05"],
  ["2026-07-28", "2025-11-25"],
  ["1900-01-01", "2025-11-25"],
])("negotiates a handshake for %s as %s", (requested, answered) => {
  const r = repo();
  const [hello, list, invalid, discover, again, both] = exchange(r.root, [
    ...initialize(requested),
    rpc(1, "tools/list"),
    rpc(2, "tools/call", { name: "missedcase_report", arguments: { id: "synthetic-invalid" } }),
    rpc(3, "server/discover"),
    ...initialize(requested).slice(0, 1),
    modern(4, "tools/list"),
  ]);
  expect(hello.result).toMatchObject({
    protocolVersion: answered,
    capabilities: { tools: {} },
    serverInfo: { name: "missedcase" },
  });
  expect(Object.keys(list.result)).toEqual(["tools"]);
  expect(list.result.tools).toHaveLength(tools.length);
  if (answered === "2025-11-25") expect(invalid.result.isError).toBe(true);
  else expect(invalid.error.code).toBe(-32602);
  expect(JSON.stringify(invalid)).not.toContain("synthetic-invalid");
  expect(discover.error.code).toBe(-32601);
  expect(again.error.code).toBe(-32600);
  expect(both.result.resultType).toBe("complete");
});

it("accepts batches only in the revision that defines them", () => {
  const r = repo();
  const batch = [
    rpc(1, "ping"),
    { jsonrpc: "2.0", method: "notifications/cancelled" },
    rpc(2, "missing"),
  ];
  const [, replies, empty, ...rest] = exchange(r.root, [
    ...initialize("2025-03-26"),
    batch,
    [],
    [{ jsonrpc: "2.0", method: "notifications/cancelled" }],
  ]);
  expect(replies).toEqual([
    { jsonrpc: "2.0", id: 1, result: {} },
    { jsonrpc: "2.0", id: 2, error: { code: -32601, message: "Method not found" } },
  ]);
  expect(empty.error.code).toBe(-32600);
  expect(rest).toEqual([]);
  expect(exchange(r.root, [...initialize("2025-06-18"), batch])[1].error.code).toBe(-32600);
});

it("survives malformed lines without echoing them or stopping", () => {
  const r = repo();
  const replies = exchange(r.root, [
    '{"synthetic-malformed"',
    "null",
    "7",
    '{"jsonrpc":"1.0","id":"kept","method":"ping"}',
    '{"jsonrpc":"2.0","id":null,"method":"ping"}',
    '{"jsonrpc":"2.0","id":1.5,"method":"ping"}',
    '{"jsonrpc":"2.0","id":2,"method":"tools/list","params":[]}',
    rpc(3, "initialize", { protocolVersion: "2025-11-25" }),
    rpc(4, "ping"),
  ]);
  expect(replies.map((v) => [v.id, v.error?.code])).toEqual([
    [undefined, -32700],
    [undefined, -32600],
    [undefined, -32600],
    ["kept", -32600],
    [undefined, -32600],
    [undefined, -32600],
    [2, -32600],
    [3, -32602],
    [4, undefined],
  ]);
  expect(JSON.stringify(replies)).not.toContain("synthetic-malformed");
});

it("explains, compares and summarizes saved evidence without private fields or writes", () => {
  const r = project();
  expect(run(r.root, "learn", r.id, "--json").status).toBe(0);
  const second = JSON.parse(run(r.root, "check", "--seed", "7", "--json").stdout).id as string;
  expect(second).not.toBe(r.id);
  const files = () => readdirSync(r.root, { recursive: true }).map(String).sort();
  const before = files();
  const calls = [
    { name: "missedcase_report", arguments: { id: r.id } },
    { name: "fault_explain", arguments: { id: r.id } },
    { name: "fault_compare", arguments: { left: r.id, right: second } },
    { name: "fault_insights" },
  ];
  const [list, ...replies] = exchange(r.root, [
    modern(0, "tools/list"),
    ...calls.map((params, i) => modern(i + 1, "tools/call", params)),
  ]);
  // Neither a new run nor any other file. Reading is not checking.
  expect(files()).toEqual(before);
  for (const [i, reply] of replies.entries()) {
    const { structuredContent, content, isError } = reply.result;
    expect(isError).toBeUndefined();
    const ajv = new Ajv();
    expect(ajv.validate(list.result.tools[i].inputSchema, calls[i]?.arguments ?? {})).toBe(true);
    expect(ajv.validate(list.result.tools[i].outputSchema, structuredContent)).toBe(true);
    expect(JSON.parse(content[0].text)).toEqual(structuredContent);
    expect(content[0].text).not.toMatch(/Synthetic marker|987654|123456|age <=/);
  }
  const [, explained, compared, insights] = replies.map((v) => v.result.structuredContent);
  expect(explained).toMatchObject({
    id: r.id,
    exitCode: 1,
    cases: [{ id: "deadline", verdict: "persistent-failure", reason: expect.any(String) }],
    omittedCases: 0,
    mutation: { survived: 1 },
  });
  expect(compared).toMatchObject({
    left: { id: r.id },
    right: { id: second },
    sameSeed: false,
    changes: [],
    omittedChanges: 0,
  });
  expect(insights).toMatchObject({ runs: 1, invalid: 0, omittedRisks: 0 });
  expect(insights.risks[0]).toMatchObject({ module: "limit.mjs", runs: 1 });
});

it("bounds lists and hides failures in the added tools", () => {
  const r = repo();
  r.commit({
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
  const id = JSON.parse(run(r.root, "check", "--json").stdout).id as string;
  r.commit({
    "missedcase.json": JSON.stringify({
      version: 1,
      dependencies: "none",
      cases: [
        {
          id: "other",
          module: "public.mjs",
          export: "accept",
          criterion: "Synthetic marker",
          args: [],
          expected: true,
          control: { args: [], expected: true },
        },
      ],
    }),
  });
  const other = JSON.parse(run(r.root, "check", "--json").stdout).id as string;
  r.put(".missedcase/learning/MC-00000000000000000000.json", "synthetic-malformed");
  const call = (n: number, name: string, args: object) =>
    modern(n, "tools/call", { name, arguments: args });
  const absent = "MC-0123456789ABCDEF0123";
  const [explained, compared, insights, ...failures] = exchange(r.root, [
    call(1, "fault_explain", { id }),
    call(2, "fault_compare", { left: id, right: other }),
    call(3, "fault_insights", {}),
    call(4, "fault_compare", { left: id, right: absent }),
    call(5, "fault_compare", { left: id }),
    call(6, "fault_explain", { id, path: "synthetic-path" }),
    call(7, "fault_insights", { export: true }),
  ]);
  expect(explained.result.structuredContent.cases).toHaveLength(50);
  expect(explained.result.structuredContent.omittedCases).toBe(1);
  expect(compared.result.structuredContent.changes).toHaveLength(50);
  expect(compared.result.structuredContent.omittedChanges).toBe(2);
  expect(insights.result.structuredContent).toMatchObject({ runs: 0, invalid: 1 });
  for (const reply of failures) {
    expect(reply.result.isError).toBe(true);
    expect(reply.result.structuredContent).toBeUndefined();
    expect(JSON.stringify(reply)).not.toMatch(/synthetic|MissedCase fixture/);
  }
});
