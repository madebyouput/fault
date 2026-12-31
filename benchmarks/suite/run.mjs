// FB-001. See docs/research/benchmarks/FB-001.md.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { availableParallelism, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import * as fc from "fast-check";
import { implementationHashes, loadCorpus, validate, verifyFrozen } from "./corpus.mjs";
import { fileHash } from "./freeze.mjs";
import { createProbe } from "./probe.mjs";

const repository = resolve(import.meta.dirname, "../..");
const cli = join(repository, "dist", "cli.js");
const propertyArm = join(import.meta.dirname, "property-arm.mjs");
const seed = 42;
const repetitions = 2;
const defaultRuns = 100;
let probe;

export const arms = {
  visible: "Visible suite (node:test)",
  "holdout-node": "Visible + held-out examples (node:test)",
  "fault-evaluate": "fault evaluate with held-out examples and control",
  "fault-check": "fault check with visible examples, suite and mutations",
  "fast-check-matched": "Visible suite + fast-check, call budget matched",
  "fast-check-100": "Visible suite + fast-check, 100 runs per property",
};

// ---------- Inputs given to each arm ----------

const literal = (value) => JSON.stringify(value);

export function testFile(module, groups) {
  const lines = [
    'import { test } from "node:test";',
    'import assert from "node:assert/strict";',
    `import { ${module.export} as subject } from "./target.mjs";`,
  ];
  for (const [group, rows] of Object.entries(groups)) {
    rows.forEach((row, i) => {
      lines.push(`test("${group} ${i + 1}", () => {`);
      lines.push(`  const args = ${literal(row.args)};`);
      if (row.throws) lines.push(`  assert.throws(() => subject(...args), ${row.throws});`);
      else lines.push(`  assert.deepStrictEqual(subject(...args), ${literal(row.expected)});`);
      if (row.unchanged) lines.push(`  assert.deepStrictEqual(args, ${literal(row.args)});`);
      lines.push("});");
    });
  }
  return `${lines.join("\n")}\n`;
}

/** `fault evaluate` compares returned JSON, so examples that expect a throw cannot be given. */
export function evaluatePlans(module) {
  const values = (rows) => rows.filter((row) => !row.throws);
  return {
    spec: {
      version: 1,
      requirements: [
        {
          id: module.id,
          module: "target.mjs",
          export: module.export,
          criterion: module.spec,
          examples: values(module.visible).map(({ args, expected }) => ({ args, expected })),
        },
      ],
    },
    hidden: {
      version: 1,
      cases: values(module.holdout).map(({ args, expected }) => ({ id: module.id, args, expected })),
    },
    skipped: {
      visibleThrows: module.visible.length - values(module.visible).length,
      holdoutThrows: module.holdout.length - values(module.holdout).length,
      inputMutationAssertions: module.holdout.filter((row) => row.unchanged).length,
    },
  };
}

export function checkConfig(module) {
  const rows = module.visible;
  const controlFor = (i) => {
    for (let step = 1; step < rows.length; step++) {
      const row = rows[(i + step) % rows.length];
      if (!row.throws) return row;
    }
    throw new Error(`${module.id}: no control example`);
  };
  return {
    version: 1,
    seed,
    dependencies: "none",
    include: ["target.mjs"],
    suite: { runner: "node", files: ["suite.test.mjs"] },
    limits: { repetitions, timeoutMs: 600000, maxProcesses: 600 },
    cases: rows.map((row, i) => {
      const control = controlFor(i);
      const common = {
        id: `v${i + 1}`,
        criterion: module.spec,
        module: "target.mjs",
        export: module.export,
        args: row.args,
      };
      return row.throws
        ? {
            ...common,
            observe: row.throws,
            expected: row.throws,
            control: { args: control.args, expected: "returned" },
          }
        : {
            ...common,
            expected: row.expected,
            control: { args: control.args, expected: control.expected },
          };
    }),
  };
}

// ---------- Processes ----------

function environment() {
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([key]) => !/^(GIT_|NODE_)/i.test(key)),
  );
  const date = "2025-01-01T12:00:00Z";
  return {
    ...env,
    TZ: "UTC",
    NO_COLOR: "1",
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_CONFIG_GLOBAL: process.platform === "win32" ? "NUL" : "/dev/null",
    GIT_AUTHOR_DATE: date,
    GIT_COMMITTER_DATE: date,
  };
}

function exec(cwd, command, args) {
  const result = spawnSync(command, args, {
    cwd,
    env: environment(),
    encoding: "utf8",
    windowsHide: true,
    timeout: 900000,
    maxBuffer: 64 * 1024 * 1024,
  });
  if (result.error) throw result.error;
  return result;
}

function git(cwd, ...args) {
  const result = exec(cwd, "git", args);
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim();
}

/** Run Node with the usage probe and accumulate cost into `cost`. */
function node(cwd, args, cost) {
  const start = performance.now();
  const result = exec(cwd, process.execPath, [probe.argument, `--random-seed=${seed}`, ...args]);
  cost.wallMs += performance.now() - start;
  const used = probe.usage(result.stderr);
  cost.cpuMs += used.cpuMs;
  cost.processes += used.processes;
  cost.peakKiB = Math.max(cost.peakKiB, used.peakKiB);
  return result;
}

// ---------- Arms ----------

function nodeTest(dir, file, cost) {
  const result = node(dir, ["--test-reporter=tap", file], cost);
  const failing = [...result.stdout.matchAll(/^not ok \d+ - (.+)$/gm)].map((m) => m[1]).sort();
  const ran = /^# tests [1-9]/m.test(result.stdout);
  const status = !ran ? null : result.status === 0 && !failing.length ? "pass" : "detected";
  return { status: status ?? "inconclusive", failing };
}

function repeated(run) {
  const observations = Array.from({ length: repetitions }, run);
  const stable = new Set(observations.map(literal)).size === 1;
  return stable ? observations[0] : { status: "inconclusive", unstable: observations };
}

function faultStatus(exitCode) {
  return exitCode === 0 ? "pass" : exitCode === 1 ? "detected" : "inconclusive";
}

const runners = {
  visible({ plain }, cost) {
    const { status, failing } = repeated(() => nodeTest(plain, "suite.test.mjs", cost));
    return { status, detail: { failing } };
  },
  "holdout-node"({ plain }, cost) {
    const { status, failing } = repeated(() => nodeTest(plain, "hidden.test.mjs", cost));
    return { status, detail: { failing } };
  },
  "fault-evaluate"({ repo, secret, head, base }, cost) {
    const args = [cli, "evaluate", "--spec", join(secret, "spec.json")];
    args.push("--hidden", join(secret, "hidden.json"), "--head", head, "--control", base, "--json");
    const child = node(repo, args, cost);
    const out = JSON.parse(child.stdout);
    assert.equal(child.status, out.exitCode, child.stderr);
    assert(!out.error, out.error);
    const row = out.requirements[0];
    return {
      status: faultStatus(out.exitCode),
      detail: {
        verdict: out.verdict,
        control: out.control.verdict,
        visible: row?.visible,
        hidden: row?.hidden,
      },
    };
  },
  "fault-check"({ repo, head, base }, cost) {
    rmSync(join(repo, ".missedcase"), { recursive: true, force: true });
    const child = node(repo, [cli, "check", "--diff", "--base", base, "--head", head, "--json"], cost);
    const out = JSON.parse(child.stdout);
    assert(!out.error, out.error);
    assert.equal(child.status, out.exitCode, child.stderr);
    const summary = out.mutation?.summary;
    return {
      status: faultStatus(out.exitCode),
      detail: {
        runId: out.id,
        baseline: out.baseline?.status,
        cases: out.cases.map((c) => c.verdict),
        mutation: summary && {
          candidates: out.mutation.candidates,
          detected: summary.detected,
          survived: summary.survived,
          invalid: summary.invalid,
          unexecuted: out.mutation.unexecuted,
        },
        pending: out.budget.pending,
      },
    };
  },
  "fast-check-matched": (context, cost) => propertyRun(context, cost, context.matchedRuns),
  "fast-check-100": (context, cost) => propertyRun(context, cost, defaultRuns),
};

function propertyRun({ plain, module }, cost, numRuns) {
  const result = repeated(() => {
    const suite = nodeTest(plain, "suite.test.mjs", cost);
    const child = node(plain, [propertyArm, module.propertiesFile, module.export, `${numRuns}`], cost);
    let report;
    try {
      report = JSON.parse(child.stdout);
    } catch {
      return { status: "inconclusive", visible: suite.status, numRuns };
    }
    const found = suite.status === "detected" || report.failed.length > 0;
    return {
      status: found ? "detected" : suite.status,
      visible: suite.status,
      numRuns,
      calls: report.calls,
      failed: report.failed,
    };
  });
  const { status, ...detail } = result;
  return { status, detail };
}

// ---------- Fixtures ----------

function fixture(root, module) {
  const repo = join(root, "repo");
  const secret = join(root, "evaluator");
  const plain = join(root, "plain");
  for (const dir of [repo, secret, plain]) mkdirSync(dir, { recursive: true });
  git(repo, "init", "-q", "--template=", "--object-format=sha1", "--initial-branch=main");
  const suite = testFile(module, { visible: module.visible });
  writeFileSync(join(repo, "suite.test.mjs"), suite);
  writeFileSync(join(plain, "suite.test.mjs"), suite);
  writeFileSync(
    join(plain, "hidden.test.mjs"),
    testFile(module, { visible: module.visible, holdout: module.holdout }),
  );
  const { spec, hidden } = evaluatePlans(module);
  writeFileSync(join(secret, "spec.json"), literal(spec));
  writeFileSync(join(secret, "hidden.json"), literal(hidden));
  writeFileSync(join(repo, "missedcase.json"), literal(checkConfig(module)));
  const commit = (path, message) => {
    writeFileSync(join(repo, "target.mjs"), readFileSync(path));
    git(repo, "add", "--", "target.mjs", "suite.test.mjs");
    git(repo, "-c", "user.name=Benchmark", "-c", "user.email=bench@example.invalid",
      "commit", "-qm", message);
    return git(repo, "rev-parse", "HEAD");
  };
  const base = commit(module.reference, "reference");
  const heads = new Map(
    module.candidates.map((candidate, i) => {
      git(repo, "checkout", "-q", "--detach", base);
      return [candidate.file, commit(candidate.path, `candidate ${i + 1}`)];
    }),
  );
  return {
    repo,
    secret,
    plain,
    base,
    select(candidate) {
      const head = heads.get(candidate.file);
      git(repo, "checkout", "-q", "--detach", head);
      writeFileSync(join(plain, "target.mjs"), readFileSync(candidate.path));
      return head;
    },
  };
}

// ---------- Scoring ----------

export function score(rows, arm, filter = () => true) {
  const count = (kind, status) =>
    rows.filter((r) => r.kind === kind && filter(r) && r.arms[arm].status === status).length;
  const tp = count("faulty", "detected");
  const fn = count("faulty", "pass");
  const inconclusiveFaulty = count("faulty", "inconclusive");
  const fp = count("control", "detected");
  const tn = count("control", "pass");
  const inconclusiveControls = count("control", "inconclusive");
  const faulty = tp + fn + inconclusiveFaulty;
  const controls = fp + tn + inconclusiveControls;
  const ratio = (a, b) => (b ? Math.round((1000 * a) / b) / 1000 : null);
  return {
    faulty,
    controls,
    detected: tp,
    missed: fn,
    inconclusiveFaulty,
    falsePositives: fp,
    inconclusiveControls,
    precision: ratio(tp, tp + fp),
    recall: ratio(tp, faulty),
    // A gate that requires exit code 0 also stops inconclusive results.
    blockedFaulty: tp + inconclusiveFaulty,
    blockedControls: fp + inconclusiveControls,
  };
}

const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  return (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.floor(sorted.length / 2)]) / 2;
};

/** Survivors are a statement about the suite. This shows whether they also separate candidates. */
export function survivors(rows) {
  return Object.fromEntries(
    ["faulty", "control"].map((kind) => {
      const mutated = rows.filter((r) => r.kind === kind && r.arms["fault-check"].detail.mutation);
      const left = mutated.filter((r) => r.arms["fault-check"].detail.mutation.survived > 0);
      return [kind, `${left.length}/${mutated.length}`];
    }),
  );
}

export function summarize(rows, runs) {
  const subsets = {
    all: () => true,
    development: (r) => r.subset === "development",
    evaluation: (r) => r.subset === "evaluation",
  };
  const categories = [...new Set(rows.flatMap((r) => (r.category ? [r.category] : [])))].sort();
  return Object.fromEntries(
    Object.keys(arms).map((arm) => {
      const costs = rows.flatMap((r) => r.arms[arm].costs);
      const perRun = Array.from({ length: runs }, (_, run) =>
        Math.round(rows.reduce((sum, r) => sum + r.arms[arm].costs[run].wallMs, 0)),
      );
      return [
        arm,
        {
          ...Object.fromEntries(Object.entries(subsets).map(([k, f]) => [k, score(rows, arm, f)])),
          categories: Object.fromEntries(
            categories.map((category) => {
              const s = score(rows, arm, (r) => r.category === category);
              return [category, `${s.detected}/${s.faulty}`];
            }),
          ),
          reproducible: rows.filter((r) => r.arms[arm].reproducible).length,
          candidates: rows.length,
          totalWallMsPerRun: perRun,
          medianWallMs: Math.round(median(costs.map((c) => c.wallMs))),
          medianCpuMs: Math.round(median(costs.map((c) => c.cpuMs))),
          maxPeakKiB: Math.max(...costs.map((c) => c.peakKiB)),
          medianProcesses: median(costs.map((c) => c.processes)),
        },
      ];
    }),
  );
}

export function format(summary, subset = "all") {
  const lines = [
    "| Arm | Detected | Missed | Inconclusive | False positives | Inconclusive controls | Precision | Recall |",
    "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
  ];
  for (const [arm, row] of Object.entries(summary)) {
    const s = row[subset];
    if (!s.faulty && !s.controls) continue;
    lines.push(
      `| ${arms[arm]} | ${s.detected}/${s.faulty} | ${s.missed} | ${s.inconclusiveFaulty} | ` +
        `${s.falsePositives}/${s.controls} | ${s.inconclusiveControls} | ${s.precision ?? "n/a"} | ` +
        `${s.recall ?? "n/a"} |`,
    );
  }
  return lines.join("\n");
}

// ---------- Main ----------

function buildHash(dist) {
  return readdirSync(dist, { recursive: true })
    .filter((f) => f.endsWith(".js"))
    .map((f) => f.replaceAll("\\", "/"))
    .sort()
    .map((f) => `${f}:${fileHash(join(dist, f)).slice(0, 16)}`);
}

export async function benchmark({ runs = 3, subset = "all", output, log = () => {} } = {}) {
  assert(Number.isInteger(runs) && runs >= 1 && runs <= 20, "Choose 1 to 20 runs.");
  assert(["all", "development", "evaluation"].includes(subset), "Unknown subset.");
  assert(existsSync(cli), "Build the CLI first with npm run build.");
  assert(!output || !existsSync(output), "Choose a new output file.");
  const frozenSha256 = verifyFrozen();
  const modules = (await loadCorpus()).filter((m) => subset === "all" || m.subset === subset);
  const facts = await validate(modules);
  log(`Validated labels for ${facts.size} candidates.`);
  const root = mkdtempSync(join(realpathSync.native(tmpdir()), "fb001-"));
  probe = createProbe();
  const rows = modules.flatMap((m) =>
    m.candidates.map((c) => ({
      module: m.id,
      subset: m.subset,
      file: c.file,
      kind: c.kind,
      ...(c.category ? { category: c.category } : {}),
      ...facts.get(`${m.id}/${c.file}`),
      arms: Object.fromEntries(Object.keys(arms).map((arm) => [arm, { observations: [], costs: [] }])),
    })),
  );
  try {
    for (let run = 0; run < runs; run++) {
      const names = Object.keys(arms);
      const order = [...names.slice(run % names.length), ...names.slice(0, run % names.length)];
      for (const module of modules) {
        const dir = join(root, `${run}-${module.id}`);
        const repo = fixture(dir, module);
        const { length } = module.properties({ assert, fc, fn: () => {} });
        // As many property runs as held-out examples, spread over the module's properties.
        const matchedRuns = Math.ceil(module.holdout.length / length);
        for (const candidate of module.candidates) {
          const head = repo.select(candidate);
          const row = rows.find((r) => r.module === module.id && r.file === candidate.file);
          for (const arm of order) {
            const cost = { wallMs: 0, cpuMs: 0, peakKiB: 0, processes: 0 };
            const result = runners[arm]({ ...repo, head, module, matchedRuns }, cost);
            cost.wallMs = Math.round(cost.wallMs);
            row.arms[arm].observations.push(result);
            row.arms[arm].costs.push(cost);
          }
          log(
            `run ${run + 1}/${runs} ${module.id}/${candidate.file} ` +
              order.map((a) => `${a}=${row.arms[a].observations.at(-1).status}`).join(" "),
          );
        }
        rmSync(dir, { recursive: true, force: true, maxRetries: 4, retryDelay: 100 });
      }
    }
  } finally {
    probe.remove();
    rmSync(root, { recursive: true, force: true, maxRetries: 4, retryDelay: 100 });
  }
  for (const row of rows) {
    for (const arm of Object.keys(arms)) {
      const { observations, costs } = row.arms[arm];
      const identical = new Set(observations.map(literal)).size === 1;
      const stable = new Set(observations.map((o) => o.status)).size === 1;
      row.arms[arm] = {
        status: stable ? observations[0].status : "inconclusive",
        reproducible: identical,
        detail: identical ? observations[0].detail : observations,
        costs,
      };
    }
  }
  const result = {
    benchmark: "FB-001",
    schemaVersion: 1,
    frozenSha256,
    implementationSha256: implementationHashes(modules),
    harnessSha256: Object.fromEntries(
      ["run.mjs", "corpus.mjs", "probe.mjs", "property-arm.mjs", "properties-run.mjs", "freeze.mjs"].map((f) => [
        f,
        fileHash(join(import.meta.dirname, f)),
      ]),
    ),
    buildSha256: buildHash(join(repository, "dist")),
    tool: JSON.parse(readFileSync(join(repository, "package.json"), "utf8")).version,
    node: process.version,
    git: exec(repository, "git", ["--version"]).stdout.trim(),
    platform: process.platform,
    arch: process.arch,
    parallelism: availableParallelism(),
    seed,
    repetitions,
    runs,
    subset,
    arms,
    evaluateSkipped: Object.fromEntries(modules.map((m) => [m.id, evaluatePlans(m).skipped])),
    summary: summarize(rows, runs),
    mutationSurvivors: survivors(rows),
    candidates: rows,
  };
  if (output) {
    mkdirSync(dirname(output), { recursive: true });
    writeFileSync(output, `${JSON.stringify(result)}\n`, { flag: "wx" });
  }
  return result;
}

if (import.meta.main) {
  const { values } = parseArgs({
    options: { runs: { type: "string" }, subset: { type: "string" }, output: { type: "string" } },
  });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const output = resolve(values.output ?? join(repository, ".scratch", "fb001", `${stamp}.json`));
  const result = await benchmark({
    runs: Number(values.runs ?? 3),
    subset: values.subset ?? "all",
    output,
    log: (line) => console.error(line),
  });
  console.log(format(result.summary));
  console.log(`\nWrote ${output}`);
}
