import { createInterface } from "node:readline";
import { z } from "zod";
import { fileSchema, idSchema } from "./contracts.js";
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

function summary(r: Report) {
  const rows = r.mutation?.results.filter((row) => row.status !== "detected") ?? [];
  const thresholds = r.mutation?.files?.filter((f) => f.status !== "passed");
  const omitted = (items: unknown[]) => Math.max(0, items.length - limit);
  return output.parse({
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
  });
}

const request = z.object({
  jsonrpc: z.literal("2.0"),
  id: z.union([z.string(), z.number()]).optional(),
  method: z.string(),
  params: z.unknown().optional(),
});
const tool = {
  name: "missedcase_report",
  description:
    "Read a saved Fault run by MC ID or the latest run. Returns up to 50 entries per list. Does not execute tests or return source, arguments or test titles.",
  inputSchema: {
    type: "object",
    properties: { id: { type: "string", pattern: "^MC-[A-F0-9]{20}$" } },
    additionalProperties: false,
  },
  get outputSchema() {
    return z.toJSONSchema(output, { target: "draft-7" });
  },
  annotations: { readOnlyHint: true, openWorldHint: false },
};
const call = z.object({
  name: z.literal(tool.name),
  arguments: z.strictObject({ id: runId.optional() }).default({}),
});
export function handler(root: string) {
  let state: "new" | "requested" | "ready" = "new";
  return (line: string) => {
    const error = (code: number, message: string, id: string | number | null = null) => ({
      jsonrpc: "2.0",
      id,
      error: { code, message },
    });
    let value: unknown;
    try {
      value = JSON.parse(line);
    } catch {
      return error(-32700, "Parse error");
    }
    const parsed = request.safeParse(value);
    if (!parsed.success) return error(-32600, "Invalid request");
    const { id, method, params } = parsed.data;
    if (id === undefined) {
      if (method === "notifications/initialized" && state === "requested") state = "ready";
      return;
    }
    const respond = (result: unknown) => ({ jsonrpc: "2.0", id, result });
    if (method === "ping") return respond({});
    if (method === "initialize" && state === "new") {
      if (
        !z
          .object({
            protocolVersion: z.string(),
            capabilities: z.object({}),
            clientInfo: z.object({ name: z.string(), version: z.string() }),
          })
          .safeParse(params).success
      )
        return error(-32602, "Invalid initialization parameters", id);
      state = "requested";
      return respond({
        protocolVersion: "2025-06-18",
        capabilities: { tools: {} },
        serverInfo: { name: "missedcase", version },
      });
    }
    if (state !== "ready") return error(-32002, "Initialize the server first", id);
    if (method === "tools/list") return respond({ tools: [tool] });
    if (method !== "tools/call") return error(-32601, "Method not found", id);
    const input = call.safeParse(params);
    if (!input.success) return error(-32602, "Use missedcase_report with an optional run ID", id);
    try {
      const data = summary(readReport(root, input.data.arguments.id));
      return respond({
        structuredContent: data,
        content: [{ type: "text", text: JSON.stringify(data) }],
      });
    } catch {
      return respond({
        isError: true,
        content: [
          { type: "text", text: "Saved report missing or invalid. Check the project and run ID." },
        ],
      });
    }
  };
}
export async function serve(root: string) {
  const handle = handler(root);
  for await (const line of createInterface({ input: process.stdin, crlfDelay: Infinity })) {
    const reply = handle(line);
    if (reply) process.stdout.write(`${JSON.stringify(reply)}\n`);
  }
}
