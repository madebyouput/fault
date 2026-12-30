import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

// An independent process for every check keeps the peak RSS measurements separate.
const { arm, dist, base, head, config } = JSON.parse(readFileSync(0, "utf8"));
const root = process.cwd();
const load = (file) => import(pathToFileURL(join(dist, file)).href);
const { configSchema } = await load("config.js");
const { check } = await load("engine.js");
const { persist, version } = await load("report.js");
const parsed = configSchema.parse(config);
const report = await check(root, parsed, {
  base, head, strategy: "generic", adaptive: arm === "adaptive",
});
let learned;
if (arm === "training") {
  const { learnRun } = await load("learning.js");
  persist(root, report, parsed);
  learned = (await learnRun(root, report.id, parsed)).observations.length;
}
const { workerPeakKiB, processes, durationMs, pending } = report.budget;
const { results, summary, candidates, unexecuted } = report.mutation ?? {};
console.log(JSON.stringify({
  evidence: {
    version, id: report.id, exitCode: report.exitCode, baseline: report.baseline.status,
    failedTests: report.baseline.outcomes.map((row) => row.failedTests),
    cases: report.cases.map(({ id, verdict }) => ({ id, verdict })),
    pending, learned,
    mutation: results && {
      candidates, unexecuted, summary,
      edits: results.map(({ candidate: c, status, detectedBy }) => ({
        id: c.id, file: c.file, from: c.from, to: c.to, status, detectedBy,
      })),
    },
  },
  controllerPeakKiB: process.resourceUsage().maxRSS, workerPeakKiB, processes, durationMs,
}));
