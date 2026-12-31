// Editor-independent logic. It runs the CLI installed in the workspace and reads public reports.
const { spawn, spawnSync } = require("node:child_process");
const { createHash } = require("node:crypto");
const { lstat, readdir, readFile, realpath, stat } = require("node:fs/promises");
const { delimiter, isAbsolute, join, relative, sep } = require("node:path");

const runId = /^MC-[A-F0-9]{20}$/;
const profiles = ["quick", "standard", "deep", "local"];

function fail(code, message, detail) {
  return Object.assign(new Error(message), { code, detail });
}

const clean = (value) => String(value ?? "").replace(/[\p{Cc}\p{Cf}]/gu, " ");

function within(root, path) {
  const rel = relative(root, path);
  return !!rel && !isAbsolute(rel) && rel.split(sep)[0] !== "..";
}

/** The scoped package wins. The legacy name applies only when the scoped one is absent. */
async function resolveCli(root) {
  let packageRoot = join(root, "node_modules", "@madebyouput", "fault");
  try {
    await lstat(packageRoot);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    packageRoot = join(root, "node_modules", "missedcase");
  }
  const cli = join(packageRoot, "dist", "cli.js");
  try {
    if ((await stat(cli)).isFile()) return cli;
  } catch {
    /* Reported below. */
  }
  throw fail(
    "NOT_INSTALLED",
    "No local CLI in this folder. Install a reviewed build of @madebyouput/fault as a dev dependency.",
  );
}

/** An absolute Node path. Never one that the workspace itself could provide through PATH. */
async function findNode({
  root,
  configured,
  path = process.env.PATH,
  platform = process.platform,
}) {
  const isFile = async (file) => (await stat(file).catch(() => null))?.isFile() === true;
  if (configured) {
    if (!isAbsolute(configured) || !(await isFile(configured)))
      throw fail("NO_NODE", "Set fault.nodePath to the absolute path of a Node.js executable.");
    return configured;
  }
  const name = platform === "win32" ? "node.exe" : "node";
  for (const entry of (path ?? "").split(delimiter)) {
    const folder = entry.replace(/^"(.*)"$/, "$1");
    if (!isAbsolute(folder)) continue;
    const file = join(folder, name);
    // Compare real paths so links and letter case cannot smuggle a workspace folder back in.
    const actual = await realpath(file).catch(() => null);
    if (actual && !within(root, actual) && (await isFile(actual))) return file;
  }
  throw fail("NO_NODE", "Node.js 24.12 or later was not found on PATH. Set fault.nodePath.");
}

/** Kill the CLI and everything it started. Its POSIX workers lead their own process groups. */
function killTree(pid) {
  if (process.platform === "win32") {
    const tool = join(process.env.SystemRoot ?? "C:\\Windows", "System32", "taskkill.exe");
    spawnSync(tool, ["/pid", String(pid), "/T", "/F"], {
      windowsHide: true,
      stdio: "ignore",
      timeout: 10000,
    });
    return;
  }
  const signal = (target, name) => {
    try {
      process.kill(target, name);
    } catch {
      /* Already gone, or not a group leader. */
    }
  };
  const found = new Set([pid]);
  signal(-pid, "SIGSTOP");
  signal(pid, "SIGSTOP");
  // Freeze parents first and rescan until no new descendant appears.
  for (let grew = true; grew; ) {
    grew = false;
    const table = spawnSync("/bin/ps", ["-A", "-o", "pid=,ppid="], { encoding: "utf8" }).stdout;
    for (const row of (table ?? "").split("\n")) {
      const [child, parent] = row.trim().split(/\s+/).map(Number);
      if (child && found.has(parent) && !found.has(child)) {
        found.add(child);
        signal(child, "SIGSTOP");
        grew = true;
      }
    }
  }
  for (const id of found) {
    signal(-id, "SIGKILL");
    signal(id, "SIGKILL");
  }
}

function run(
  { node, cli, root },
  args,
  { signal, timeoutMs, onOutput, maxBytes = 64 * 1024 * 1024 } = {},
) {
  return new Promise((done, reject) => {
    const result = { code: null, stdout: "", stderr: "", cancelled: false, timedOut: false };
    if (signal?.aborted) return done({ ...result, cancelled: true });
    const child = spawn(node, [cli, ...args], {
      cwd: root,
      // Windows would otherwise run a git.exe planted in the project before the one on PATH.
      env: { ...process.env, NO_COLOR: "1", NoDefaultCurrentDirectoryInExePath: "1" },
      detached: process.platform !== "win32",
      windowsHide: true,
      shell: false,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let size = 0;
    const stop = () => child.pid && child.exitCode === null && killTree(child.pid);
    const cancel = () => {
      result.cancelled = true;
      stop();
    };
    const timer =
      timeoutMs &&
      setTimeout(() => {
        result.timedOut = true;
        stop();
      }, timeoutMs);
    signal?.addEventListener("abort", cancel, { once: true });
    const finish = () => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", cancel);
    };
    for (const name of ["stdout", "stderr"]) {
      child[name].setEncoding("utf8");
      child[name].on("data", (chunk) => {
        size += chunk.length;
        if (size > maxBytes) return stop();
        result[name] += chunk;
        onOutput?.(chunk);
      });
    }
    child.on("error", () => {
      finish();
      reject(fail("NO_NODE", "Could not start Node.js. Check fault.nodePath."));
    });
    child.on("close", (code) => {
      finish();
      done({ ...result, code });
    });
  });
}

/** Throw when a run was cancelled or timed out, before reading any of its output. */
function interrupted(result) {
  if (result.cancelled) throw fail("CANCELLED", "Cancelled.");
  if (result.timedOut) throw fail("TIMEOUT", "The CLI did not answer in time.");
}

/** Parse --json output. A verdict exit code of 1 or 2 is data, not a failed invocation. */
function parseJson(result) {
  interrupted(result);
  let data;
  try {
    data = JSON.parse(result.stdout);
  } catch {
    throw fail(
      "UNREADABLE",
      `The CLI returned no readable result (exit ${result.code}). Run Check Installation.`,
      result.stderr.slice(-2000),
    );
  }
  if (data?.error !== undefined && data.schemaVersion === undefined)
    throw fail("CLI", clean(data.error));
  return data;
}

function checkReport(data) {
  if (data?.schemaVersion !== 1 || !runId.test(data.id))
    throw fail("UNKNOWN_REPORT", "Unknown report format.");
  return data;
}

async function loadReport(target, id, options) {
  if (id !== undefined && !runId.test(id)) throw fail("UNKNOWN_REPORT", "Invalid run ID.");
  const args = id ? ["report", id, "--json"] : ["report", "--json"];
  return checkReport(parseJson(await run(target, args, { timeoutMs: 30000, ...options })));
}

async function formatReport(target, id, format) {
  if (!runId.test(id) || !["markdown", "html"].includes(format))
    throw fail("UNKNOWN_REPORT", "Invalid run ID or format.");
  const result = await run(target, ["report", id, "--format", format], { timeoutMs: 30000 });
  interrupted(result);
  if (result.code !== 0)
    throw fail(
      "CLI",
      clean(result.stderr.replace(/^ouput fault_\s+/, ""))
        .trim()
        .slice(0, 500),
    );
  return result.stdout;
}

/** Saved run IDs, newest first. Only names and timestamps are read here. */
async function listRuns(root) {
  const folder = join(root, ".missedcase", "runs");
  const names = await readdir(folder).catch(() => []);
  const runs = await Promise.all(
    names
      .filter((name) => runId.test(name))
      .map(async (id) => {
        const info = await lstat(join(folder, id, "missedcase-report.json")).catch(() => null);
        return info?.isFile() ? { id, time: info.mtime } : null;
      }),
  );
  return runs.filter(Boolean).sort((a, b) => b.time - a.time);
}

/** A reported path as a regular file inside the project, or null. */
async function locate(root, file) {
  const unsafe = (parts) =>
    parts.some((p) => !p || p === "." || p === ".." || /[\\:]/.test(p)) ||
    parts.some((p) => /^(?:\.git|\.missedcase|node_modules)$/i.test(p));
  if (typeof file !== "string" || unsafe(file.split("/"))) return null;
  const path = join(root, file);
  try {
    const actual = await realpath(path);
    if (!within(root, actual) || unsafe(relative(root, actual).split(sep))) return null;
    const info = await stat(actual);
    return info.isFile() && info.size <= 128 * 1024 * 1024 ? path : null;
  } catch {
    return null;
  }
}

/** True when the file still has the bytes the run observed. LF runs also match CRLF checkouts. */
async function matches(root, { file, fileSha256 }) {
  const path = await locate(root, file);
  if (!path) return false;
  try {
    const text = await readFile(path, "utf8");
    const hash = (value) => createHash("sha256").update(value).digest("hex");
    return hash(text) === fileSha256 || hash(text.replaceAll("\r\n", "\n")) === fileSha256;
  } catch {
    return false;
  }
}

/** Surviving mutations whose source is unchanged, grouped by file with zero-based positions. */
async function survivors(root, report) {
  const checked = new Map();
  const files = new Map();
  let skipped = 0;
  for (const { candidate, status, detectedBy } of report.mutation?.results ?? []) {
    if (status !== "survived") continue;
    const key = JSON.stringify([candidate.file, candidate.fileSha256]);
    if (!checked.has(key)) checked.set(key, await matches(root, candidate));
    if (!checked.get(key)) {
      skipped++;
      continue;
    }
    const items = files.get(candidate.file) ?? [];
    items.push({
      line: candidate.line - 1,
      start: candidate.column - 1,
      end: candidate.endColumn - 1,
      id: candidate.id,
      detectedBy,
      message: clean(
        `Original suite missed ${candidate.from} → ${candidate.to}. ` +
          (detectedBy ? `Caught by ${detectedBy}.` : "Review the expected behavior."),
      ),
    });
    files.set(candidate.file, items);
  }
  return { files, skipped, id: report.id, status: report.status, hasMutations: !!report.mutation };
}

/** Everything in a report that did not come out clean, in the order a reviewer needs it. */
function findings(report) {
  const out = [];
  const add = (group, label, description, detail, location = {}) =>
    out.push({
      group,
      label: clean(label),
      description: clean(description),
      detail: clean(detail),
      ...location,
    });
  const mutation = (group, row) => {
    const c = row.candidate;
    add(
      group,
      `${c.file}:${c.line}`,
      `${c.from} → ${c.to}${row.status === "survived" ? "" : ` (${row.status})`}`,
      row.detectedBy ? `Caught by ${row.detectedBy}. ${row.reason}` : row.reason,
      {
        file: c.file,
        fileSha256: c.fileSha256,
        line: c.line - 1,
        start: c.column - 1,
        end: c.endColumn - 1,
      },
    );
  };
  const cases = (group, verdicts) => {
    for (const c of report.cases ?? []) {
      if (!verdicts.includes(c.verdict)) continue;
      const file = c.test.startsWith("<") ? c.module : c.test;
      add(group, c.id, c.verdict, c.reason, { file });
    }
  };
  const results = report.mutation?.results ?? [];
  cases("Regressions", ["regression"]);
  cases("Failing cases", ["persistent-failure"]);
  for (const p of report.properties ?? [])
    if (p.verdict === "violation") add("Property violations", p.id, p.verdict, p.reason);
  const baseline = report.baseline;
  if (baseline && baseline.status !== "passed") {
    const description = `original suite ${baseline.status}`;
    for (const file of baseline.files)
      add("Original suite", file, description, baseline.reason, { file });
    if (!baseline.files.length)
      add("Original suite", baseline.runner, description, baseline.reason);
  }
  for (const gate of report.mutation?.files ?? [])
    if (gate.status !== "passed")
      add(
        "File thresholds",
        gate.file,
        gate.status,
        `${gate.detected} detected, ${gate.survived} survived, minimum ${gate.minScore}%.`,
        { file: gate.file },
      );
  for (const row of results) if (row.status === "survived") mutation("Surviving mutations", row);
  cases("Cases to review", ["flaky", "inconclusive", "difference"]);
  for (const p of report.properties ?? [])
    if (p.verdict === "flaky" || p.verdict === "inconclusive")
      add("Properties to review", p.id, p.verdict, p.reason);
  for (const row of results)
    if (["flaky", "inconclusive", "timeout"].includes(row.status))
      mutation("Unresolved mutations", row);
  for (const task of report.budget?.pending ?? [])
    add("Unfinished work", task, "not run", "The budget ended before this work.");
  return out;
}

const counts = (m) =>
  m
    ? `${m.detected}/${m.denominator} detected, ${m.survived} survived, ${m.additional} caught by added cases, ${m.flaky} flaky, ${m.invalid} invalid, ${m.timeouts} timeouts, ${m.excluded} excluded`
    : "no data";

function summarize(report) {
  const { head, worktree } = report.environment.git;
  const lines = [
    `${report.id}  ${report.status} (exit ${report.exitCode})  ${report.reproducibility}`,
    `Revision    ${head.revision}${worktree ? " with working files" : ""}`,
    `Suite       ${report.baseline?.status ?? "not selected"}`,
    `Mutations   ${counts(report.mutation?.summary)}`,
    ...report.cases.map((c) => `Case        ${c.id}  ${c.verdict}`),
    ...report.properties.map((p) => `Property    ${p.id}  ${p.verdict}`),
  ];
  if (report.mutation?.unexecuted) lines.push(`Unexecuted  ${report.mutation.unexecuted} variants`);
  if (report.budget.pending.length) lines.push(`Pending     ${report.budget.pending.join(", ")}`);
  return lines.map(clean);
}

function explanation(data) {
  return [
    `${data.id}  ${data.status} (exit ${data.exitCode})  ${data.reproducibility}`,
    `Revision    ${data.revision}`,
    `Suite       ${data.baseline ?? "not selected"}`,
    `Mutations   ${counts(data.mutation)}`,
    ...data.cases.map((c) => `Case        ${c.id}  ${c.verdict}  ${c.reason}`),
    ...data.properties.map((p) => `Property    ${p.id}  ${p.verdict}`),
    `Unfinished  ${data.unfinished.join(", ") || "none"}`,
    `Cost        ${data.durationMs} ms, ${data.processes} processes, seed ${data.seed}`,
  ].map(clean);
}

/** Flags come from a fixed list and bounded numbers, never from free text. */
function checkArgs({ scope, profile, timeoutSeconds }) {
  const args = ["check", "--json"];
  if (scope === "worktree") args.push("--worktree", "--diff");
  if (profiles.includes(profile)) args.push("--profile", profile);
  if (Number.isInteger(timeoutSeconds) && timeoutSeconds > 0 && timeoutSeconds <= 3600)
    args.push("--timeout", String(timeoutSeconds * 1000));
  return args;
}

module.exports = {
  checkArgs,
  checkReport,
  explanation,
  findings,
  findNode,
  formatReport,
  interrupted,
  listRuns,
  loadReport,
  locate,
  matches,
  parseJson,
  resolveCli,
  run,
  summarize,
  survivors,
};
