import { lstatSync, realpathSync } from "node:fs";
import { basename, dirname, isAbsolute, relative, resolve, sep } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import { Budget, limitsFor } from "./budget.js";
import { configSchema } from "./config.js";
import { agrees, type Json, probeSchema } from "./contracts.js";
import { committed, git, revision } from "./git.js";
import { assertPublicData, readJson } from "./safety.js";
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

function readInput(root: string, file: string, hidden: boolean) {
  const path = resolve(root, file);
  const stat = lstatSync(path);
  if (!stat.isFile()) throw new Error();
  if (hidden) {
    const physical = realpathSync.native(path);
    if (
      stat.nlink !== 1 ||
      [root, ...workerReadRoots()].some(
        (dir) => contains(dir, path) || contains(realpathSync.native(dir), physical),
      )
    )
      throw new Error();
  }
  const value = readJson(dirname(path), basename(path));
  assertPublicData(value);
  // Reject inputs that would change in the JSON worker protocol, such as -0.
  if (!isDeepStrictEqual(value, JSON.parse(JSON.stringify(value)))) throw new Error();
  return value;
}

function inputs(root: string, specPath: string, hiddenPath: string) {
  try {
    const { requirements } = spec.parse(readInput(root, specPath, false));
    const { cases } = holdout.parse(readInput(root, hiddenPath, true));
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

async function probe(session: Session, call: Call, expected: Json) {
  if (!session.pair.head.files.has(call.module)) return "inconclusive";
  let first: Json | undefined;
  for (let i = 0; i < session.budget.limits.repetitions; i++) {
    const reply = await session.observe(session.pair.head, [call], "evaluate");
    const actual = reply.kind === "observe" ? reply.values[0] : undefined;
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
) {
  const counts = { passed: 0, failed: 0, inconclusive: 0 };
  for (const { args, expected } of cases) {
    // Never spread the requirement or example into the worker request.
    const call = { module: target.module, export: target.export, args };
    counts[await probe(session, call, expected)]++;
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

async function run(root: string, sha: string, plan: ReturnType<typeof inputs>) {
  try {
    const snapshot = committed(root, sha);
    const session = new Session(
      { root, head: snapshot, base: null, worktree: false },
      configSchema.parse({ version: 1, dependencies: "none" }),
      new Budget(
        limitsFor("standard", {
          repetitions: 2,
          processTimeoutMs: 5000,
          maxProcesses: maxProbes * 2,
        }),
      ),
    );
    const requirements = [];
    for (const r of plan) {
      const visible = await tally(session, r, r.examples);
      const hidden = await tally(session, r, r.hidden);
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

export async function evaluate(
  root: string,
  specPath: string,
  hiddenPath: string,
  head = "HEAD",
  control?: string,
) {
  if (git(root, ["rev-parse", "--show-prefix"]).toString().trim())
    throw new Error("Run Fault at the Git repository root.");
  const plan = inputs(root, specPath, hiddenPath);
  const candidate = revision(root, head);
  const metadata = { version: 1, revision: candidate } as const;
  let reference: { revision: string; verdict: ReturnType<typeof verdict> } | undefined;
  if (control !== undefined) {
    const sha = revision(root, control);
    if (sha === candidate) throw new Error("Choose distinct candidate and control revisions.");
    reference = { revision: sha, verdict: (await run(root, sha, plan)).verdict };
    if (reference.verdict !== "passed")
      return {
        ...metadata,
        control: reference,
        verdict: "inconclusive",
        exitCode: 2,
        requirements: [],
      } as const;
  }
  const result = await run(root, candidate, plan);
  return {
    ...metadata,
    ...(reference ? { control: reference } : {}),
    ...result,
    exitCode: result.verdict === "inconclusive" ? 2 : result.verdict === "passed" ? 0 : 1,
  } as const;
}
