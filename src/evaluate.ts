import { lstatSync, realpathSync, writeFileSync } from "node:fs";
import { basename, dirname, isAbsolute, relative, resolve, sep } from "node:path";
import { isDeepStrictEqual } from "node:util";
import ts from "typescript";
import { z } from "zod";
import { Budget, limitsFor } from "./budget.js";
import { configSchema } from "./config.js";
import { agrees, type Json, probeSchema } from "./contracts.js";
import { committed, requireRoot, revision } from "./git.js";
import { matrixExamples } from "./matrix.js";
import { version } from "./report.js";
import { assertPublicData, createFile, digest, readJson, readText } from "./safety.js";
import { type Call, Session, workerReadRoots } from "./session.js";

const maxProbes = 100;
const example = probeSchema.pick({ args: true, expected: true });
const requirement = probeSchema.pick({ id: true, module: true, export: true }).extend({
  criterion: z.string().trim().min(1).max(2048),
  examples: z.array(example).min(1).max(maxProbes),
});
const spec = z.strictObject({
  version: z.literal(1),
  requirements: z.array(requirement).min(1).max(maxProbes),
});
const holdout = z.strictObject({
  version: z.literal(1),
  cases: z
    .array(probeSchema.pick({ id: true, args: true, expected: true }))
    .min(1)
    .max(maxProbes),
});

function contains(dir: string, path: string) {
  const rel = relative(dir, path);
  return !isAbsolute(rel) && rel !== ".." && !rel.startsWith(`..${sep}`);
}

function privatePath(root: string, file: string) {
  const path = resolve(root, file);
  const physical = resolve(realpathSync.native(dirname(path)), basename(path));
  if (
    [root, ...workerReadRoots()].some(
      (dir) => contains(dir, path) || contains(realpathSync.native(dir), physical),
    )
  )
    throw new Error();
  return path;
}

/** Digits and exponent of a number, so that 1.0, 1 and 1e0 match. */
function decimal(text: string) {
  const [, whole = "", part = "", power = "0"] =
    /^(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/i.exec(text) ?? [];
  const digits = `${whole}${part}`.replace(/^0+/, "");
  const kept = digits.replace(/0+$/, "");
  return kept ? `${kept}e${Number(power) - part.length + digits.length - kept.length}` : "0";
}

/** JSON.parse keeps the last repeated key and rounds long numbers. Refuse both in answer keys. */
function exactJson(text: string): boolean {
  let exact = true;
  const visit = (node: ts.Node) => {
    if (ts.isObjectLiteralExpression(node)) {
      const keys = node.properties.map((p) => (p.name && "text" in p.name ? p.name.text : ""));
      if (new Set(keys).size !== keys.length) exact = false;
    }
    if (ts.isNumericLiteral(node)) {
      if (decimal(node.getText()) !== decimal(String(Number(node.getText())))) exact = false;
    }
    ts.forEachChild(node, visit);
  };
  visit(ts.createSourceFile("data.ts", `(${text})`, ts.ScriptTarget.Latest, true));
  return exact;
}

function readInput(root: string, file: string, hidden: boolean, limit?: number) {
  const path = resolve(root, file);
  const stat = lstatSync(path);
  if (!stat.isFile()) throw new Error();
  if (hidden && (stat.nlink !== 1 || !privatePath(root, file))) throw new Error();
  const value = readJson(dirname(path), basename(path), limit);
  if (!exactJson(readText(dirname(path), basename(path), limit))) throw new Error();
  assertPublicData(value);
  // Reject inputs that would change in the JSON worker protocol, such as -0.
  if (!isDeepStrictEqual(value, JSON.parse(JSON.stringify(value)))) throw new Error();
  return value;
}

function inputs(publicPlan: unknown, privatePlan: unknown) {
  try {
    const { requirements } = spec.parse(publicPlan);
    const { cases } = holdout.parse(privatePlan);
    const ids = new Set(requirements.map((r) => r.id));
    if (ids.size !== requirements.length || cases.some((c) => !ids.has(c.id))) throw new Error();
    if (requirements.reduce((n, r) => n + r.examples.length, cases.length) > maxProbes)
      throw new Error();
    const seen = new Map<string, Json[][]>();
    return requirements.map((r) => {
      const hidden = cases.filter((c) => c.id === r.id);
      if (!hidden.length) throw new Error();
      const key = JSON.stringify([r.module, r.export]);
      const prior = seen.get(key) ?? [];
      for (const { args } of [...r.examples, ...hidden]) {
        if (prior.some((prev) => isDeepStrictEqual(prev, args))) throw new Error();
        prior.push(args);
      }
      seen.set(key, prior);
      return { ...r, hidden };
    });
  } catch {
    // Parsing errors (including schema paths) may quote private fixture data.
    throw new Error(
      "Invalid or unsafe specification or hidden cases. Check paths, coverage and distinct inputs.",
    );
  }
}

type Trace = { revision: string; values: (Json | undefined)[][] };
async function probe(session: Session, call: Call, expected: Json, trace?: Trace) {
  const values: (Json | undefined)[] = [];
  trace?.values.push(values);
  if (!session.pair.head.files.has(call.module)) return "inconclusive";
  let first: Json | undefined;
  for (let i = 0; i < session.budget.limits.repetitions; i++) {
    const reply = await session.observe(session.pair.head, [call], "evaluate");
    const actual = reply.kind === "observe" ? reply.values[0] : undefined;
    if (actual !== undefined) values.push(actual);
    if (actual === undefined || (first !== undefined && !agrees(first, actual)))
      return "inconclusive";
    first = actual;
  }
  return first !== undefined && agrees(first, expected) ? "passed" : "failed";
}

async function tally(
  session: Session,
  target: z.infer<typeof requirement>,
  cases: z.infer<typeof example>[],
  trace?: Trace,
) {
  const counts = { passed: 0, failed: 0, inconclusive: 0 };
  for (const { args, expected } of cases) {
    // Never spread the requirement or example into the worker request.
    const call = { module: target.module, export: target.export, args };
    counts[await probe(session, call, expected, trace)]++;
  }
  return counts;
}

function verdict(rows: { visible: Counts; hidden: Counts }[]) {
  if (rows.some((r) => r.visible.inconclusive || r.hidden.inconclusive)) return "inconclusive";
  if (rows.some((r) => r.visible.failed)) return "visible-failure";
  if (rows.some((r) => r.hidden.failed)) return "verification-gap";
  return "passed";
}
type Counts = Awaited<ReturnType<typeof tally>>;

const limits = limitsFor("standard", {
  repetitions: 2,
  processTimeoutMs: 5000,
  maxProcesses: maxProbes * 2,
});
const config = configSchema.parse({ version: 1, dependencies: "none" });
const environment = {
  tool: version,
  node: process.version,
  platform: process.platform,
  arch: process.arch,
  seed: config.seed,
  dependencies: config.dependencies,
  limits,
};
async function run(root: string, sha: string, plan: ReturnType<typeof inputs>, traces?: Trace[]) {
  try {
    const trace: Trace = { revision: sha, values: [] };
    traces?.push(trace);
    const snapshot = committed(root, sha);
    const session = new Session(
      { root, head: snapshot, base: null, worktree: false },
      config,
      new Budget(limits),
    );
    const requirements = [];
    for (const r of plan) {
      const visible = await tally(session, r, r.examples, trace);
      const hidden = await tally(session, r, r.hidden, trace);
      requirements.push({
        id: r.id,
        verdict: verdict([{ visible, hidden }]),
        visible,
        hidden,
      } as const);
    }
    return { verdict: verdict(requirements), requirements } as const;
  } catch {
    throw new Error(
      "Unable to evaluate the selected Git revision. Check the snapshot and worker runtime.",
    );
  }
}

async function execute(
  root: string,
  plan: ReturnType<typeof inputs>,
  head = "HEAD",
  control?: string,
  traces?: Trace[],
) {
  requireRoot(root);
  const candidate = revision(root, head);
  const metadata = { version: 1, revision: candidate } as const;
  let reference: { revision: string; verdict: ReturnType<typeof verdict> } | undefined;
  if (control !== undefined) {
    const sha = revision(root, control);
    if (sha === candidate) throw new Error("Choose distinct candidate and control revisions.");
    reference = { revision: sha, verdict: (await run(root, sha, plan, traces)).verdict };
    if (reference.verdict !== "passed")
      return {
        ...metadata,
        control: reference,
        verdict: "inconclusive",
        exitCode: 2,
        requirements: [],
      } as const;
  }
  const result = await run(root, candidate, plan, traces);
  return {
    ...metadata,
    ...(reference ? { control: reference } : {}),
    ...result,
    exitCode: result.verdict === "inconclusive" ? 2 : result.verdict === "passed" ? 0 : 1,
  } as const;
}

// Holdout authoring has no Git dependency and reads neither module nor candidate patch.
export function design(root: string, specFile: string, table: string, output: string, id: string) {
  try {
    const { requirements } = spec.parse(readInput(root, specFile, false));
    const target = requirements.find((r) => r.id === id);
    const { plan, cases } = matrixExamples(root, table);
    if (
      !target ||
      target.module !== plan.module ||
      target.export !== plan.export ||
      target.criterion !== plan.criterion
    )
      throw new Error();
    const visibleExamples = requirements
      .filter((r) => r.module === target.module && r.export === target.export)
      .flatMap((r) => r.examples);
    const selected = cases
      .filter((c) => {
        const visible = visibleExamples.filter((e) => isDeepStrictEqual(e.args, c.args));
        if (visible.some((e) => !agrees(e.expected, c.expected))) throw new Error();
        return !visible.length;
      })
      .map((c) => ({ id, ...c }));
    const data = { version: 1, cases: selected };
    inputs({ version: 1, requirements: [target] }, data);
    createFile(root, output, `${JSON.stringify(data, null, 2)}\n`);
    return { version: 1, id, generated: selected.length };
  } catch {
    throw new Error(
      "Check matrix, criterion, visible answers and a new reviewer-relative output file.",
    );
  }
}

const maxRecord = 64 * 1024 * 1024;
export async function evaluate(
  root: string,
  specFile: string,
  hiddenFile: string,
  head?: string,
  control?: string,
  record?: string,
) {
  let publicPlan: unknown, privatePlan: unknown;
  try {
    publicPlan = readInput(root, specFile, false);
    privatePlan = readInput(root, hiddenFile, true);
  } catch {
    throw new Error(
      "Use valid JSON files and keep hidden cases outside the checkout and worker runtime.",
    );
  }
  const traces: Trace[] = [];
  const result = await execute(
    root,
    inputs(publicPlan, privatePlan),
    head,
    control,
    record ? traces : undefined,
  );
  if (record !== undefined) {
    try {
      const data = { version: 1, environment, publicPlan, privatePlan, traces, result };
      assertPublicData(data);
      const text = JSON.stringify({ data, sha256: digest(data) });
      if (Buffer.byteLength(text) > maxRecord) throw new Error();
      writeFileSync(privatePath(root, record), text, { flag: "wx", mode: 0o600 });
    } catch {
      throw new Error(
        "Cannot save evidence. Choose a new private file outside the checkout and worker runtime.",
      );
    }
  }
  return result;
}

const sha = z.string().regex(/^[a-f0-9]{40}(?:[a-f0-9]{24})?$/);
export async function replayPrivate(root: string, file: string) {
  try {
    const { data, sha256 } = z
      .strictObject({ data: z.record(z.string(), z.unknown()), sha256: z.string() })
      .parse(readInput(root, file, true, maxRecord));
    if (
      data.version !== 1 ||
      digest(data) !== sha256 ||
      !isDeepStrictEqual(environment, data.environment)
    )
      throw new Error();
    const pin = z
      .object({ revision: sha, control: z.object({ revision: sha }).optional() })
      .parse(data.result);
    const traces: Trace[] = [];
    const result = await execute(
      root,
      inputs(data.publicPlan, data.privatePlan),
      pin.revision,
      pin.control?.revision,
      traces,
    );
    if (!isDeepStrictEqual(result, data.result) || !isDeepStrictEqual(traces, data.traces))
      throw new Error();
    return { ...result, matched: true };
  } catch {
    throw new Error(
      "Private replay failed. Check the original record, environment, revisions and observations.",
    );
  }
}
