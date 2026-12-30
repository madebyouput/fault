import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

const corpus = JSON.parse(readFileSync(new URL("corpus.json", import.meta.url), "utf8"));
const sha = (value) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const corpusSha256 = sha(corpus);
assert.equal(corpusSha256, "f573fbf686a8556417330914ba08bf44d8e06009f215e642efb5ef266c7e79b0");
function buildHash(dist) {
  return sha(readdirSync(dist, { recursive: true }).filter(f => f.endsWith(".js"))
    .map(f => f.replaceAll("\\", "/")).sort().map(f => [f, sha(readFileSync(join(dist, f), "utf8"))]));
}
const seed = 42;
const repetitions = 2;
const limits = { timeoutMs: 120000, processTimeoutMs: 20000, maxProcesses: 120, repetitions };

function configFor(panel, rows) {
  return {
    version: 1, seed, dependencies: "none", profile: "standard",
    include: rows.map(({ id }) => `${id}.mjs`),
    suite: { runner: "node", files: ["suite.test.mjs"] },
    limits: { ...limits, maxMutants: panel === "mutations" ? 4 : 0 },
    cases: rows.map(({ id, rule, check, control }) => ({
      id, criterion: rule, module: `${id}.mjs`, export: "value",
      args: [check[0]], expected: check[1],
      control: { args: [control[0]], expected: control[1] },
    })),
  };
}

// Never inherit the caller's Git index, object store, hooks, or Node preloads.
function run(cwd, command, args, input, statuses = [0]) {
  const env = Object.fromEntries(Object.entries(process.env).filter(
    ([key]) => !/^(GIT_|NODE_)/i.test(key),
  ));
  const date = "2025-01-01T12:00:00Z";
  const result = spawnSync(command, args, {
    cwd, input, encoding: "utf8", windowsHide: true, timeout: limits.timeoutMs + 30000,
    env: {
      ...env, TZ: "UTC", GIT_CONFIG_NOSYSTEM: "1",
      GIT_CONFIG_GLOBAL: process.platform === "win32" ? "NUL" : "/dev/null",
      GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date,
    },
  });
  if (result.error) throw result.error;
  if (!statuses.includes(result.status))
    throw new Error(`${command} failed (${result.status}) ${result.stderr}`);
  return result.stdout.trim();
}

export function fixture(root, rows) {
  const git = (...args) => run(root, "git", args);
  git("init", "-q", "--template=", "--object-format=sha1", "--initial-branch=main");
  const suite = [
    'import { test } from "node:test";',
    'import assert from "node:assert/strict";',
    ...rows.flatMap(({ id, suite: [input, expected] }) => [
      `import { value as ${id} } from "./${id}.mjs";`,
      `test("${id}", () => assert.deepEqual(${id}(${JSON.stringify(input)}), ${JSON.stringify(expected)}));`,
    ]),
  ];
  writeFileSync(join(root, "suite.test.mjs"), suite.join("\n") + "\n");
  return (phase) => {
    for (const row of rows) {
      writeFileSync(join(root, `${row.id}.mjs`), `export const value = x => ${row[phase] ?? row.base};\n`);
    }
    git("add", "--", "suite.test.mjs", ...rows.map(({ id }) => `${id}.mjs`));
    git("-c", "user.name=Benchmark", "-c", "user.email=test@example.invalid",
      "commit", "--allow-empty", "-qm", phase);
    return git("rev-parse", "HEAD");
  };
}

function nodeSuite(root, rows) {
  const reporter = new URL("node.mjs", import.meta.url);
  const observations = [];
  for (let i = 0; i < repetitions; i++) {
    const result = JSON.parse(run(root, process.execPath, [
      `--random-seed=${seed}`, "--test", "--test-concurrency=1",
      `--test-reporter=${reporter.href}`, "suite.test.mjs",
    ], undefined, [0, 1]));
    assert.deepEqual(result.cases.map(c => c.id).sort(), rows.map(r => r.id).sort());
    observations.push(result);
  }
  const cases = observations[0].cases.map(({ id, verdict }) => ({
    id, verdict: observations.every(o => o.cases.find(c => c.id === id)?.verdict === verdict)
      ? verdict : "inconclusive",
  }));
  return {
    evidence: { cases },
    controllerPeakKiB: Math.max(...observations.map(o => o.controllerPeakKiB)),
    processes: repetitions,
  };
}

function measure(root, rows, input) {
  const start = performance.now();
  const result = input.arm === "node:test" ? nodeSuite(root, rows) :
    JSON.parse(run(root, process.execPath, [join(import.meta.dirname, "arm.mjs")], JSON.stringify(input)));
  return { arm: input.arm, ...result, wallMs: Math.round(performance.now() - start) };
}

export function score(rows, cases) {
  const found = [], missed = [], falsePositives = [], inconclusive = [];
  for (const { id, witness } of rows) {
    const verdict = cases.find(c => c.id === id)?.verdict;
    const alarm = verdict === "regression" || verdict === "failed";
    if (!alarm && verdict !== "passed-both" && verdict !== "passed") inconclusive.push(id);
    else if (witness) (alarm ? found : missed).push(id);
    else if (alarm) falsePositives.push(id);
  }
  return { found, missed, falsePositives, inconclusive };
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.floor(sorted.length / 2)]) / 2;
}

export function summarize(trials) {
  const observations = new Set(trials.map(t => sha(t.evidence)));
  return {
    identicalEvidence: observations.size === 1,
    distinctObservations: observations.size,
    medianWallMs: median(trials.map(t => t.wallMs)),
    controllerPeakKiB: Math.max(...trials.map(t => t.controllerPeakKiB)),
    workerPeakKiB: Math.max(...trials.map(t => t.workerPeakKiB ?? 0)) || null,
  };
}

export function formatBenchmark(result) {
  const lines = [`Synthetic benchmark • ${result.repeats} trial(s) • ${result.node} • seed ${result.seed}`];
  for (const [name, { evaluations, training }] of Object.entries({
    regressions: result.regressions, mutations: result.mutations,
  })) {
    lines.push(`\n${name} • training ${training.wallMs} ms • ${training.evidence.learned} observations`);
    for (const [phase, { summary, trials }] of Object.entries(evaluations)) {
      lines.push(phase);
      for (const [arm, stats] of Object.entries(summary)) {
        const { score, firstTwo, evidence } = trials.find(t => t.arm === arm);
        const cost = `median ${stats.medianWallMs} ms • controller peak ${stats.controllerPeakKiB} KiB`;
        let outcome = "no mutation report";
        if (score) {
          outcome = `${score.found.length} found, ${score.missed.length} missed, ` +
            `${score.falsePositives.length} false positives, ${score.inconclusive.length} inconclusive`;
        } else if (firstTwo) {
          const { summary: counts, candidates, unexecuted } = evidence.mutation;
          outcome = `${counts.detected} suite + ${counts.additional} additional of ${counts.denominator} scored ` +
            `(${candidates} candidates, ${unexecuted} unexecuted) • first two ${firstTwo.suiteDetected} + ${firstTwo.additional}`;
        }
        if (!stats.identicalEvidence) outcome = "observations differed across trials, inspect JSON";
        lines.push(`  ${arm.padEnd(10)} ${outcome} • ${cost}`);
      }
    }
  }
  lines.push("\nThe direct suite and revision checkers perform different work. See docs/BENCHMARKS.md.");
  return lines.join("\n");
}

async function panel(name, repeats, upstreamDist, dist) {
  const rows = corpus[name];
  const root = mkdtempSync(join(tmpdir(), "fault-benchmark-"));
  try {
    const commit = fixture(root, rows);
    const config = configFor(name, rows);
    const initial = commit("initial");
    const prior = commit("training");
    const training = measure(root, rows, { arm: "training", dist, config, base: initial, head: prior });
    // The learner has returned before any evaluation revision exists.
    const base = commit("base");
    const heads = name === "mutations" ? ["recurrent", "candidate"] : ["candidate"];
    const evaluations = {};
    for (const phase of heads) {
      const head = commit(phase);
      const arms = ["generic", "adaptive"];
      if (upstreamDist) arms.push("upstream");
      if (name === "regressions") arms.push("node:test");
      const trials = [];
      for (let i = 0; i < repeats; i++) {
        const offset = i % arms.length;
        for (const arm of [...arms.slice(offset), ...arms.slice(0, offset)]) {
          const result = measure(root, rows, {
            arm, dist: arm === "upstream" ? resolve(upstreamDist) : dist, config, base, head,
          });
          if (name === "regressions") result.score = score(rows, result.evidence.cases);
          const edits = result.evidence.mutation?.edits.slice(0, 2);
          if (edits) result.firstTwo = {
            suiteDetected: edits.filter(edit => edit.status === "detected").length,
            survived: edits.filter(edit => edit.status === "survived").length,
            additional: edits.filter(edit => edit.detectedBy).length,
          };
          trials.push(result);
        }
      }
      const summary = Object.fromEntries(arms.map(arm => [arm, summarize(trials.filter(t => t.arm === arm))]));
      evaluations[phase] = { head, summary, trials };
    }
    // Validate labels separately from the configured examples used for scoring.
    for (const row of rows.filter(row => row.witness)) {
      const [input, expected] = row.witness;
      const { value } = await import(pathToFileURL(join(root, `${row.id}.mjs`)).href);
      assert.notDeepEqual(value(input), expected);
    }
    return { initial, prior, training, base, configSha256: sha(config), evaluations };
  } finally {
    rmSync(root, { recursive: true, force: true, maxRetries: 4 });
  }
}

export async function benchmark({ repeats = 3, upstreamDist, output,
  dist = resolve(import.meta.dirname, "../../dist") } = {}) {
  if (!Number.isInteger(repeats) || repeats < 1 || repeats > 20)
    throw new Error("Choose 1 to 20 benchmark repeats.");
  if (output && existsSync(output)) throw new Error("Choose a new benchmark output file.");
  dist = resolve(dist);
  const result = {
    schemaVersion: 1, corpusSha256, seed, limits, repeats,
    node: process.version, git: run(import.meta.dirname, "git", ["--version"]),
    platform: process.platform, arch: process.arch,
    buildSha256: buildHash(dist), upstreamSha256: upstreamDist && buildHash(upstreamDist),
    regressions: await panel("regressions", repeats, upstreamDist, dist),
    mutations: await panel("mutations", repeats, upstreamDist, dist),
  };
  if (output) writeFileSync(output, JSON.stringify(result, null, 2) + "\n", { flag: "wx" });
  return result;
}

if (import.meta.main) {
  const { values } = parseArgs({ options: {
    repeats: { type: "string" }, output: { type: "string" }, "upstream-dist": { type: "string" },
    dist: { type: "string" },
  } });
  const result = await benchmark({
    repeats: Number(values.repeats ?? 3), output: values.output, upstreamDist: values["upstream-dist"],
    dist: values.dist && resolve(values.dist),
  });
  console.log(formatBenchmark(result));
}
