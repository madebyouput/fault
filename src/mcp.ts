import { createInterface } from "node:readline";
import { z } from "zod";
import { fileSchema, idSchema } from "./contracts.js";
import { compare, explain } from "./insights.js";
import { learningMemory } from "./learning.js";
import { type Report, readReport, reportSchema, runId, version } from "./report.js";

const limit = 50;
const count = z.int().nonnegative();
const report = reportSchema.shape;
const mutation = report.mutation.unwrap().shape;
const candidate = mutation.results.element.shape.candidate.shape;
const output = z.strictObject({
  schemaVersion: z.literal(1),
  id: runId,
  revision: report.environment.shape.git.shape.head.shape.revision,
  worktree: z.boolean(),
  scan: z.boolean(),
  status: report.status,
  exitCode: report.exitCode,
  reproducibility: report.reproducibility,
  baseline: report.baseline.unwrap().shape.status.optional(),
  partial: z.boolean(),
  pending: count,
  cases: z
    .array(z.object({ id: idSchema, verdict: report.cases.element.shape.verdict }))
    .max(limit),
  omittedCases: count,
  properties: z
    .array(z.object({ id: idSchema, verdict: report.properties.element.shape.verdict }))
    .max(limit),
  omittedProperties: count,
  summary: mutation.summary.optional(),
  unexecuted: count,
  skipped: count,
  fileThresholds: z
    .array(mutation.files.unwrap().element.extend({ file: fileSchema }))
    .max(limit)
    .optional(),
  omittedFileThresholds: count,
  findings: z
    .array(
      z.strictObject({
        file: fileSchema,
        line: candidate.line,
        column: candidate.column,
        status: mutation.results.element.shape.status,
      }),
    )
    .max(limit),
  omitted: count,
});
const omitted = (items: unknown[]) => Math.max(0, items.length - limit);

function summary(r: Report) {
  const rows = r.mutation?.results.filter((row) => row.status !== "detected") ?? [];
  const thresholds = r.mutation?.files?.filter((f) => f.status !== "passed");
  return {
    schemaVersion: 1,
    id: r.id,
    revision: r.environment.git.head.revision,
    worktree: r.environment.git.worktree,
    scan: !!r.settings.scan,
    status: r.status,
    exitCode: r.exitCode,
    reproducibility: r.reproducibility,
    baseline: r.baseline?.status,
    partial: r.budget.partial,
    pending: r.budget.pending.length,
    cases: r.cases.slice(0, limit),
    omittedCases: omitted(r.cases),
    properties: r.properties.slice(0, limit),
    omittedProperties: omitted(r.properties),
    summary: r.mutation?.summary,
    unexecuted: r.mutation?.unexecuted ?? 0,
    skipped: r.mutation?.skipped.length ?? 0,
    fileThresholds: thresholds?.slice(0, limit),
    omittedFileThresholds: omitted(thresholds ?? []),
    findings: rows.slice(0, limit).map(({ candidate: c, status }) => ({
      file: c.file,
      line: c.line,
      column: c.column,
      status,
    })),
    omitted: omitted(rows),
  };
}

const verdict = report.cases.element.shape.verdict;
const text = z.string().max(300);
const explanation = z.strictObject({
  version: z.literal(1),
  id: runId,
  revision: output.shape.revision,
  status: report.status,
  exitCode: report.exitCode,
  reproducibility: report.reproducibility,
  baseline: report.baseline.unwrap().shape.status.nullable(),
  cases: z.array(z.strictObject({ id: idSchema, verdict, reason: text })).max(limit),
  omittedCases: count,
  properties: output.shape.properties,
  omittedProperties: count,
  mutation: mutation.summary.nullable(),
  unfinished: z.array(text).max(limit),
  omittedUnfinished: count,
  seed: report.settings.shape.seed,
  durationMs: count,
  processes: count,
});

function explained(r: Report) {
  const { cases, properties, unfinished, ...rest } = explain(r);
  return {
    ...rest,
    // Verdict reasons and pending work are phrased by Fault. Bound them in case a record was edited.
    cases: cases.slice(0, limit).map((c) => ({ ...c, reason: c.reason.slice(0, 300) })),
    omittedCases: omitted(cases),
    properties: properties.slice(0, limit),
    omittedProperties: omitted(properties),
    unfinished: unfinished.slice(0, limit).map((task) => task.slice(0, 300)),
    omittedUnfinished: omitted(unfinished),
  };
}

const side = explanation.pick({
  id: true,
  revision: true,
  status: true,
  baseline: true,
  mutation: true,
  durationMs: true,
  processes: true,
});
const outcome = z
  .union([verdict, report.properties.element.shape.verdict, mutation.results.element.shape.status])
  .nullable();
const comparison = z.strictObject({
  version: z.literal(1),
  left: side,
  right: side,
  sameConfig: z.boolean(),
  sameSeed: z.boolean(),
  changes: z
    .array(
      z.strictObject({
        key: z.string().regex(/^(?:case|property|mutation)\/[A-Za-z][A-Za-z0-9_.-]{0,63}$/),
        before: outcome,
        after: outcome,
      }),
    )
    .max(limit),
  omittedChanges: count,
});

const memory = z.strictObject({
  version: z.literal(1),
  runs: count,
  invalid: count,
  stale: z
    .array(
      z.strictObject({
        run: runId,
        id: idSchema,
        reason: z.enum(["revision", "context", "source", "suite", "dependencies"]),
      }),
    )
    .max(limit),
  omittedStale: count,
  risks: z
    .array(
      z.strictObject({
        module: fileSchema,
        callable: z.string().max(512).nullable(),
        runs: count,
        failures: count,
        verifiedFixes: count,
        survived: count,
        detected: count,
        additional: count,
        equivalentInDomain: count,
        review: count,
        uncertain: count,
        processes: count,
        durationMs: count,
        detectionRate: z.number().min(0).max(1).nullable(),
      }),
    )
    .max(limit),
  omittedRisks: count,
  recommendations: z.array(z.string().max(2048)).max(limit),
  omittedRecommendations: count,
  runsWithDependencyChanges: count,
});

function insights(root: string) {
  const m = learningMemory(root);
  return {
    version: m.version,
    runs: m.runs.length,
    invalid: m.invalid,
    stale: m.stale.slice(0, limit),
    omittedStale: omitted(m.stale),
    risks: m.risks.slice(0, limit).map((r) => ({ ...r, runs: r.runs.length })),
    omittedRisks: omitted(m.risks),
    recommendations: m.recommendations.slice(0, limit),
    omittedRecommendations: omitted(m.recommendations),
    runsWithDependencyChanges: m.dependencyChanges.length,
  };
}

function define<I extends z.ZodType>(tool: {
  name: string;
  description: string;
  input: I;
  output: z.ZodType;
  usage: string;
  failure: string;
  run: (root: string, input: z.output<I>) => unknown;
}) {
  const failed = (message: string) => ({
    isError: true,
    content: [{ type: "text", text: message }],
  });
  return {
    name: tool.name,
    usage: tool.usage,
    describe: () => ({
      name: tool.name,
      description: tool.description,
      inputSchema: z.toJSONSchema(tool.input, { target: "draft-7" }),
      outputSchema: z.toJSONSchema(tool.output, { target: "draft-7" }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    }),
    /** Undefined means the arguments did not match the input schema. */
    call(root: string, args: unknown) {
      const input = tool.input.safeParse(args);
      if (!input.success) return;
      try {
        const data = tool.output.parse(tool.run(root, input.data));
        return {
          structuredContent: data,
          content: [{ type: "text", text: JSON.stringify(data) }],
        };
      } catch {
        return failed(tool.failure);
      }
    },
    reject: () => failed(tool.usage),
  };
}

const bounded =
  "Returns up to 50 entries per list. Does not execute tests or return source, arguments or test titles.";
const missing = "Saved report missing or invalid. Check the project and run ID.";
// Read-only by design. Running checks stays with the CLI and the client's own permission prompt.
const tools = [
  define({
    name: "missedcase_report",
    description: `Read a saved Fault run by MC ID or the latest run. ${bounded}`,
    input: z.strictObject({ id: runId.optional() }),
    output,
    usage: "Use missedcase_report with an optional run ID",
    failure: missing,
    run: (root, { id }) => summary(readReport(root, id)),
  }),
  define({
    name: "fault_explain",
    description: `Explain a saved Fault run by MC ID or the latest run: verdict reasons, unfinished work, seed and cost. ${bounded}`,
    input: z.strictObject({ id: runId.optional() }),
    output: explanation,
    usage: "Use fault_explain with an optional run ID",
    failure: missing,
    run: (root, { id }) => explained(readReport(root, id)),
  }),
  define({
    name: "fault_compare",
    description: `Compare two saved Fault runs by MC ID: changed outcomes and whether configuration and seed match. ${bounded}`,
    input: z.strictObject({ left: runId, right: runId }),
    output: comparison,
    usage: "Use fault_compare with the run IDs left and right",
    failure: missing,
    run(root, { left, right }) {
      const result = compare(readReport(root, left), readReport(root, right));
      return {
        ...result,
        changes: result.changes.slice(0, limit),
        omittedChanges: omitted(result.changes),
      };
    },
  }),
  define({
    name: "fault_insights",
    description: `Summarize local Fault learning records: stale observations, risk by module and follow-up. Ranking is not evidence of correctness. ${bounded}`,
    input: z.strictObject({}),
    output: memory,
    usage: "Use fault_insights without arguments",
    failure: "Local memory unavailable. Check the project root and its configuration.",
    run: insights,
  }),
];

// Per-request metadata since 2026-07-28. Earlier revisions negotiate once through initialize.
const modern = ["2026-07-28"];
const legacy = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
const meta = "io.modelcontextprotocol/";
const serverInfo = { name: "missedcase", version };
const capabilities = { tools: {} };
const instructions =
  "Reads saved local ouput fault_ runs. It cannot run checks. Use the project's installed CLI for that.";

const object = z.record(z.string(), z.unknown());
const requestId = z.union([z.string(), z.int()]);
type Id = z.infer<typeof requestId>;
const request = z.object({
  jsonrpc: z.literal("2.0"),
  id: requestId.optional(),
  method: z.string(),
  params: object.optional(),
});
const hello = z.object({
  protocolVersion: z.string(),
  capabilities: object,
  clientInfo: z.object({ name: z.string(), version: z.string() }),
});
const call = z.object({ name: z.string(), arguments: object.default({}) });

export function handler(root: string) {
  let negotiated: string | undefined;

  // The MCP schema omits an unreadable ID instead of sending null.
  const error = (code: number, message: string, id?: Id, data?: unknown) => ({
    jsonrpc: "2.0",
    ...(id !== undefined ? { id } : {}),
    error: { code, message, ...(data ? { data } : {}) },
  });

  function answer(value: unknown) {
    const parsed = request.safeParse(value);
    if (!parsed.success)
      return error(
        -32600,
        "Invalid request",
        z.object({ id: requestId }).safeParse(value).data?.id,
      );
    const { id, method, params = {} } = parsed.data;
    if (id === undefined) return;

    const metadata = object.safeParse(params._meta).data ?? {};
    const claimed = metadata[`${meta}protocolVersion`];
    const stateless = claimed !== undefined && method !== "initialize";
    const respond = (result: object) => ({
      jsonrpc: "2.0",
      id,
      result: stateless
        ? { resultType: "complete", ...result, _meta: { [`${meta}serverInfo`]: serverInfo } }
        : result,
    });

    if (stateless) {
      if (typeof claimed !== "string") return error(-32602, "Invalid protocol version", id);
      if (!modern.includes(claimed))
        return error(-32022, "Unsupported protocol version", id, {
          supported: modern,
          requested: claimed,
        });
      if (!object.safeParse(metadata[`${meta}clientCapabilities`]).success)
        return error(-32602, `Missing ${meta}clientCapabilities in _meta`, id);
      const cache = { ttlMs: 3_600_000, cacheScope: "public" };
      if (method === "server/discover")
        return respond({ supportedVersions: modern, capabilities, instructions, ...cache });
      if (method === "tools/list")
        return respond({ tools: tools.map((t) => t.describe()), ...cache });
      if (method === "subscriptions/listen") {
        if (!object.safeParse(params.notifications).success)
          return error(-32602, "Missing notifications filter", id);
        // The tool list never changes, so acknowledge an empty subscription and leave it open.
        return {
          jsonrpc: "2.0",
          method: "notifications/subscriptions/acknowledged",
          params: { _meta: { [`${meta}subscriptionId`]: id }, notifications: {} },
        };
      }
    } else {
      if (method === "ping") return respond({});
      if (method === "initialize") {
        if (negotiated) return error(-32600, "Already initialized", id);
        const input = hello.safeParse(params);
        if (!input.success) return error(-32602, "Invalid initialization parameters", id);
        const { protocolVersion } = input.data;
        negotiated = legacy.includes(protocolVersion) ? protocolVersion : "2025-11-25";
        return respond({ protocolVersion: negotiated, capabilities, serverInfo, instructions });
      }
      if (!negotiated)
        return error(-32602, `Send initialize first or ${meta}protocolVersion in _meta`, id);
      if (method === "tools/list") return respond({ tools: tools.map((t) => t.describe()) });
    }

    if (method !== "tools/call") return error(-32601, "Method not found", id);
    const input = call.safeParse(params);
    if (!input.success) return error(-32602, "Invalid tool call", id);
    const tool = tools.find((t) => t.name === input.data.name);
    if (!tool) return error(-32602, "Unknown tool", id);
    const result = tool.call(root, input.data.arguments);
    if (result) return respond(result);
    // Since 2025-11-25 invalid arguments are a tool error the model can correct.
    return stateless || negotiated === "2025-11-25"
      ? respond(tool.reject())
      : error(-32602, tool.usage, id);
  }

  return (line: string) => {
    let value: unknown;
    try {
      value = JSON.parse(line);
    } catch {
      return error(-32700, "Parse error");
    }
    // Only revision 2025-03-26 requires servers to accept JSON-RPC batches.
    if (negotiated !== "2025-03-26" || !Array.isArray(value) || !value.length) return answer(value);
    const replies = value.map(answer).filter((reply) => reply !== undefined);
    return replies.length ? replies : undefined;
  };
}
export async function serve(root: string) {
  const handle = handler(root);
  for await (const line of createInterface({ input: process.stdin, crlfDelay: Infinity })) {
    const reply = handle(line);
    if (reply) process.stdout.write(`${JSON.stringify(reply)}\n`);
  }
}
