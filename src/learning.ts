import { existsSync, readdirSync } from "node:fs";
import { isBuiltin } from "node:module";
import { posix } from "node:path";
import ts from "typescript";
import { z } from "zod";
import { type Config, configFile, loadConfig, matches } from "./config.js";
import { fileSchema, idSchema, verdictSchema } from "./contracts.js";
import { committed, commonBase, type Pair, revision, type Snapshot, working } from "./git.js";
import { candidateSchema } from "./mutation/operators.js";
import { environment, type Report, readReport, runId } from "./report.js";
import { reviewPlan } from "./review.js";
import {
  assertPublicData,
  digest,
  hash,
  inside,
  projectFile,
  readJson,
  saveLocal,
} from "./safety.js";

const sha = z.string().regex(/^[a-f0-9]{64}$/);
const count = z.int().nonnegative();
const observation = z.strictObject({
  kind: z.enum(["case", "mutation", "property"]),
  id: idSchema,
  module: fileSchema,
  callable: z.string().max(512).nullable(),
  sourceSha256: sha,
  dependenciesSha256: sha,
  outcome: z.union([
    verdictSchema,
    z.enum(["violation", "passed", "survived", "detected", "equivalent-in-domain", "timeout"]),
  ]),
  confidence: z.enum(["repeated", "sampled", "uncertain"]),
  processes: count,
  durationMs: count,
  operator: candidateSchema.shape.operator.optional(),
  detectedBy: idSchema.nullable().optional(),
  missedTest: z.union([fileSchema, idSchema]).nullable().optional(),
  review: z.boolean().optional(),
  edgeCaseSha256: sha.optional(),
});
type Observation = z.infer<typeof observation>;
const edge = z.strictObject({ from: fileSchema, to: fileSchema });
type Edge = z.infer<typeof edge>;
const learning = z.strictObject({
  version: z.literal(1),
  provenance: z.literal("check"),
  run: runId,
  revision: z.string().regex(/^[a-f0-9]{40}(?:[a-f0-9]{24})?$/),
  worktree: z.boolean(),
  tree: sha,
  createdAt: z.iso.datetime(),
  configSha256: sha,
  runtimeSha256: sha,
  planSha256: sha.nullable(),
  seed: z.int(),
  suiteSha256: sha.nullable(),
  processes: count,
  durationMs: count,
  observations: z.array(observation),
  dependencies: z.array(edge),
});
type Learning = z.infer<typeof learning>;
const envelope = z.strictObject({ data: learning, sha256: sha });
const directory = ".missedcase/learning";

function runtime({ git: _git, configSha256: _config, ...versions }: Report["environment"]) {
  return digest(versions);
}

// Inspect only the pinned snapshot. Never resolve through the host's module loader.
function fingerprints(head: Snapshot) {
  const manifests = [...head.files.keys()]
    .filter((f) => /(^|\/)(package|[jt]sconfig)\.json$/.test(f))
    .sort();
  const global = digest([head.locks, manifests.map((f) => [f, hash(head.files.get(f) ?? "")])]);
  const cache = new Map<string, string>();
  const graph = new Map<string, { uncertain: boolean; imports: Set<string> }>();
  function direct(file: string) {
    const known = graph.get(file);
    if (known) return known;
    const source = head.files.get(file)?.toString();
    const imports = new Set<string>();
    let uncertain = source === undefined || !projectFile(file);
    if (source && !uncertain) {
      // A scanner may resolve only the literal prefix of import("./name" + suffix).
      if (/\b(?:require|import)\s*\(/.test(source)) uncertain = true;
      for (const { fileName } of ts.preProcessFile(source, true, true).importedFiles) {
        if (isBuiltin(fileName)) continue;
        const base = posix.join(posix.dirname(file), fileName);
        const resolved =
          fileName.startsWith(".") &&
          ["", ".js", ".ts", ".json", "/index.js", "/index.ts"]
            .map((ext) => base + ext)
            .find((f) => head.files.has(f));
        if (resolved && projectFile(resolved)) imports.add(resolved);
        else uncertain = true;
      }
    }
    const entry = { imports, uncertain };
    graph.set(file, entry);
    return entry;
  }
  function pin(root: string): string {
    const cached = cache.get(root);
    if (cached) return cached;
    const files = new Set([root]);
    let uncertain = false;
    for (const file of files) {
      const entry = direct(file);
      uncertain ||= entry.uncertain;
      for (const dep of entry.imports) files.add(dep);
    }
    const value = uncertain
      ? head.tree
      : digest([global, [...files].sort().map((f) => [f, hash(head.files.get(f) ?? "")])]);
    cache.set(root, value);
    return value;
  }
  function edges(files: Iterable<string> = graph.keys()): Edge[] {
    return [...files].flatMap((from) => [...direct(from).imports].map((to) => ({ from, to })));
  }
  return { pin, edges };
}

function caseInputs(config: Config | undefined, id: string, pin: (file: string) => string) {
  const c = config?.cases.find((c) => c.id === id);
  if (c && "test" in c) return [pin(c.test), pin(c.control.test)];
  if (c && "reference" in c && c.reference) return [pin(c.reference.module)];
  return [];
}

function suitePin(files: string[], pin: (file: string) => string) {
  return digest(files.map((f) => [f, pin(f)]));
}

function probeModules(suite: Extract<Config["suite"], { runner: "probe" }>) {
  return [...new Set(suite.tests.map((t) => t.module))].sort();
}

function projectConfig(root: string) {
  if (existsSync(inside(root, configFile))) return loadConfig(root);
  return undefined;
}

/** Materialize a small, inspectable projection. Re-learning a run replaces its one record. */
export function learnRun(root: string, id?: string, supplied?: Config) {
  const report = readReport(root, id);
  const { git, configSha256 } = report.environment;
  const { revision: commit, tree } = git.head;
  const head = git.worktree ? working(root, revision(root, "HEAD")) : committed(root, commit);
  if (head.tree !== tree || head.revision !== commit)
    throw new Error("The recorded snapshot changed. Restore the original files before learning.");
  const candidate = supplied ?? projectConfig(root);
  const config = candidate && digest(candidate) === configSha256 ? candidate : undefined;
  const { pin, edges } = fingerprints(head);
  const observations: Observation[] = [];
  const costs = new Map<string, { processes: number; durationMs: number }>();
  for (const attempt of report.attempts) {
    const key = attempt.phase.split("/")[0] ?? "";
    const cost = costs.get(key) ?? { processes: 0, durationMs: 0 };
    cost.processes++;
    cost.durationMs += attempt.durationMs;
    costs.set(key, cost);
  }
  function add(
    data: Omit<
      Observation,
      "confidence" | "processes" | "durationMs" | "sourceSha256" | "dependenciesSha256"
    >,
    input?: unknown,
  ) {
    const source = head.files.get(data.module);
    const cost = costs.get(data.id);
    if (!source || !cost) return;
    const uncertain = ["flaky", "inconclusive", "timeout", "difference"].includes(data.outcome);
    observations.push({
      ...data,
      ...cost,
      confidence: uncertain ? "uncertain" : data.outcome === "passed" ? "sampled" : "repeated",
      sourceSha256: hash(source),
      dependenciesSha256: digest([
        pin(data.module),
        ...(data.kind === "case" ? caseInputs(config, data.id, pin) : []),
      ]),
      ...(input ? { edgeCaseSha256: digest(input) } : {}),
    });
  }
  for (const c of report.cases) {
    const spec = config?.cases.find((t) => t.id === c.id);
    add(
      {
        kind: "case",
        id: c.id,
        module: c.module,
        callable: spec && "export" in spec ? spec.export : null,
        outcome: c.verdict,
      },
      ["regression", "persistent-failure", "verified-fix"].includes(c.verdict)
        ? c.input
        : undefined,
    );
  }
  for (const p of report.properties) {
    const spec = config?.properties.find((s) => s.id === p.id && digest(s) === p.contractSha256);
    if (spec && p.verdict !== "skipped")
      add(
        {
          kind: "property",
          id: p.id,
          module: spec.module,
          callable: spec.export,
          outcome: p.verdict,
        },
        p.result?.counterexample,
      );
  }
  const reused = new Set(report.budget.reused);
  for (const m of report.mutation?.results ?? []) {
    const c = m.candidate;
    if (reused.has(c.id)) continue;
    add(
      {
        kind: "mutation",
        id: c.id,
        module: c.file,
        callable: c.callable,
        operator: c.operator,
        outcome: m.status,
        detectedBy: m.detectedBy,
        missedTest: m.ghost?.test ?? null,
        review: m.review,
      },
      m.witness?.args,
    );
  }
  const suiteFiles =
    report.baseline?.runner === "probe"
      ? config?.suite?.runner === "probe"
        ? probeModules(config.suite)
        : undefined
      : report.baseline?.files;
  const data = learning.parse({
    version: 1,
    provenance: "check",
    run: report.id,
    revision: commit,
    worktree: git.worktree,
    tree,
    createdAt: report.createdAt,
    configSha256,
    runtimeSha256: runtime(report.environment),
    planSha256: report.review.planSha256,
    seed: report.settings.seed,
    suiteSha256: suiteFiles ? suitePin(suiteFiles, pin) : null,
    processes: report.budget.processes,
    durationMs: report.budget.durationMs,
    observations,
    dependencies: edges(),
  });
  assertPublicData(data);
  const record = { data, sha256: digest(data) };
  if (Buffer.byteLength(JSON.stringify(record, null, 2)) >= 8 * 1024 * 1024)
    throw new Error("Learning record too large. Narrow the check before learning.");
  saveLocal(root, `learning/${data.run}.json`, record);
  return data;
}

function records(root: string) {
  const path = inside(root, directory);
  const runs: Learning[] = [];
  let invalid = 0;
  if (existsSync(path))
    for (const name of readdirSync(path).sort()) {
      if (!/^MC-[A-F0-9]{20}\.json$/.test(name)) continue;
      try {
        const { data, sha256 } = envelope.parse(
          readJson(root, `${directory}/${name}`, 8 * 1024 * 1024),
        );
        if (`${data.run}.json` !== name || digest(data) !== sha256) throw new Error();
        assertPublicData(data);
        runs.push(data);
      } catch {
        invalid++;
      }
    }
  return { runs, invalid };
}

type Context = {
  config: Config;
  env: Report["environment"];
  plan: string | null | undefined;
  seed: number;
};

function invalidated(
  root: string,
  head: Snapshot,
  runs: Learning[],
  context?: Context,
  pin = fingerprints(head).pin,
) {
  const { config } = context ?? {};
  const suite = config?.suite;
  const suiteSha = !suite
    ? null
    : suitePin(
        suite.runner === "probe"
          ? probeModules(suite)
          : [...head.files.keys()].filter((f) => matches(f, suite.files)).sort(),
        pin,
      );
  const ancestors = new Map<string, boolean>();
  const status = new Map<Observation, string>();
  function reachable(commit: string) {
    if (commit === head.revision) return true;
    if (!ancestors.has(commit)) {
      try {
        ancestors.set(commit, commonBase(root, head.revision, commit) === commit);
      } catch {
        ancestors.set(commit, false);
      }
    }
    return ancestors.get(commit);
  }
  for (const run of runs) {
    const reason = !reachable(run.revision)
      ? "revision"
      : context &&
          (run.configSha256 !== context.env.configSha256 ||
            run.runtimeSha256 !== runtime(context.env) ||
            run.planSha256 !== context.plan ||
            run.seed !== context.seed)
        ? "context"
        : null;
    for (const o of run.observations) {
      if (reason) status.set(o, reason);
      else if (!head.files.has(o.module) || o.sourceSha256 !== hash(head.files.get(o.module) ?? ""))
        status.set(o, "source");
      else if (
        o.kind === "mutation" &&
        (suiteSha && run.suiteSha256 ? run.suiteSha256 !== suiteSha : run.tree !== head.tree)
      )
        status.set(o, "suite");
      else if (
        o.dependenciesSha256 !==
        digest([pin(o.module), ...(o.kind === "case" ? caseInputs(config, o.id, pin) : [])])
      )
        status.set(o, "dependencies");
    }
  }
  return status;
}

function failure(o: Observation) {
  return ["regression", "persistent-failure", "violation"].includes(o.outcome);
}

// Only break ordering ties. No learned observation is a pass, failure, or cache hit.
export function priorities(
  pair: Pair,
  config: Config,
  env: Report["environment"],
  review: Report["review"],
  settings: Report["settings"],
) {
  const { runs } = records(pair.root);
  if (!runs.length) return;
  const stale = invalidated(pair.root, pair.head, runs, {
    config,
    env,
    plan: review.planSha256,
    seed: settings.seed,
  });
  const cases = new Map<string, number>();
  const mutations = new Map<string, number>();
  function bump(map: Map<string, number>, key: string, points: number) {
    map.set(key, (map.get(key) ?? 0) + points);
  }
  for (const run of runs)
    for (const o of run.observations) {
      if (stale.has(o) || o.confidence !== "repeated") continue;
      if (o.kind === "case") {
        if (failure(o)) bump(cases, o.id, 3);
        if (o.outcome === "verified-fix") bump(cases, o.id, 1);
      }
      if (o.kind === "mutation" && o.outcome === "survived") {
        bump(mutations, o.id, o.edgeCaseSha256 ? 2 : 1);
        if (
          o.detectedBy &&
          run.observations.some(
            (c) =>
              c.kind === "case" &&
              c.id === o.detectedBy &&
              c.confidence === "repeated" &&
              !stale.has(c),
          )
        )
          bump(cases, o.detectedBy, 1);
      }
    }
  // A pointer only. The engine must independently validate the original report.
  const archive =
    !pair.worktree && config.dependencies === "none" && config.suite?.runner === "probe"
      ? runs
          .filter(
            (r) =>
              !r.worktree &&
              r.revision === pair.head.revision &&
              r.tree === pair.head.tree &&
              r.seed === settings.seed &&
              r.configSha256 === env.configSha256 &&
              r.runtimeSha256 === runtime(env) &&
              r.planSha256 === review.planSha256 &&
              r.observations.some((o) => o.kind === "mutation" && !stale.has(o)),
          )
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]?.run
      : undefined;
  return { cases, mutations, archive };
}

export function learningMemory(root: string) {
  const { runs, invalid } = records(root);
  const dependencyChanges: { run: string; added: Edge[]; removed: Edge[] }[] = [];
  const risks = new Map<
    string,
    {
      module: string;
      callable: string | null;
      runs: Set<string>;
      failures: number;
      verifiedFixes: number;
      survived: number;
      detected: number;
      additional: number;
      equivalentInDomain: number;
      review: number;
      uncertain: number;
      processes: number;
      durationMs: number;
    }
  >();
  const recommendations = new Set<string>();
  const stale: { run: string; id: string; reason: string }[] = [];
  if (runs.length) {
    const head = working(root, revision(root, "HEAD"));
    const config = projectConfig(root);
    const { pin, edges } = fingerprints(head);
    let plan: Context["plan"];
    if (config) {
      try {
        plan = reviewPlan(root, config, false, head).planSha256;
      } catch {
        // A missing or changed review plan makes prior observations stale.
      }
    }
    const ignored = invalidated(
      root,
      head,
      runs,
      config
        ? {
            config,
            env: environment({ root, base: null, head, worktree: true }, config),
            plan,
            seed: config.seed,
          }
        : undefined,
      pin,
    );
    for (const run of runs) {
      const files = new Set(run.observations.map((o) => o.module));
      for (const { from, to } of run.dependencies) {
        files.add(from);
        files.add(to);
      }
      const current = edges(files);
      const before = new Set(run.dependencies.map(digest));
      const after = new Set(current.map(digest));
      const added = current.filter((e) => !before.has(digest(e)));
      const removed = run.dependencies.filter((e) => !after.has(digest(e)));
      if (added.length || removed.length) dependencyChanges.push({ run: run.run, added, removed });
      for (const o of run.observations) {
        const reason = ignored.get(o);
        if (reason) {
          stale.push({ run: run.run, id: o.id, reason });
          continue;
        }
        const key = digest([o.module, o.callable]);
        const risk = risks.get(key) ?? {
          module: o.module,
          callable: o.callable,
          runs: new Set<string>(),
          failures: 0,
          verifiedFixes: 0,
          survived: 0,
          detected: 0,
          additional: 0,
          equivalentInDomain: 0,
          review: 0,
          uncertain: 0,
          processes: 0,
          durationMs: 0,
        };
        risk.runs.add(run.run);
        risk.processes += o.processes;
        risk.durationMs += o.durationMs;
        if (failure(o)) {
          risk.failures++;
          recommendations.add(`Recheck ${o.id} in ${o.module} and verify the failing expectation.`);
        }
        if (o.outcome === "verified-fix") risk.verifiedFixes++;
        if (o.outcome === "survived") {
          risk.survived++;
          recommendations.add(`Review ${o.operator} in ${o.module} for a missing suite assertion.`);
        }
        if (o.detectedBy) risk.additional++;
        if (o.outcome === "detected") risk.detected++;
        if (o.outcome === "equivalent-in-domain") risk.equivalentInDomain++;
        if (o.review) risk.review++;
        if (o.confidence === "uncertain") {
          risk.uncertain++;
          recommendations.add(`Repeat ${o.id} under controlled conditions before relying on it.`);
        }
        risks.set(key, risk);
      }
    }
  }
  assertPublicData(dependencyChanges);
  return {
    version: 1 as const,
    runs,
    invalid,
    stale,
    dependencyChanges,
    risks: [...risks.values()]
      .map((r) => ({
        ...r,
        runs: [...r.runs],
        detectionRate: r.detected + r.survived ? r.detected / (r.detected + r.survived) : null,
      }))
      .sort((a, b) => b.failures - a.failures || b.survived - a.survived),
    recommendations: [...recommendations],
  };
}
