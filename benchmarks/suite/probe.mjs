// Preloaded into every measured Node process, including the ones it spawns with the
// same executable. Each reports its CPU time and peak RSS at exit: to a file in a
// scratch directory, or on stderr when the Node permission model forbids that write.
// Git, other non-Node helpers and `node --test` coordinator processes (which do not
// run preloads) are not observed.
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const source = (dir) => `
import cp from "node:child_process";
import { writeFileSync, writeSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
const tag = "FB_STAT ";
const seen = [];
const spawn = cp.spawn;
cp.spawn = function (file, args, options) {
  if (file !== process.execPath || !Array.isArray(args)) return spawn.apply(this, arguments);
  const child = spawn.call(this, file, ["--import=" + import.meta.url, ...args], options);
  let rest = "";
  child.stderr?.on("data", (chunk) => {
    const lines = (rest + chunk).split("\\n");
    rest = lines.pop();
    for (const line of lines) if (line.startsWith(tag)) seen.push(...JSON.parse(line.slice(tag.length)));
  });
  return child;
};
syncBuiltinESMExports();
process.once("exit", () => {
  const usage = process.resourceUsage();
  const own = { cpuUs: usage.userCPUTime + usage.systemCPUTime, rssKiB: usage.maxRSS };
  const rows = JSON.stringify([own, ...seen]);
  try {
    writeFileSync(${JSON.stringify(dir)} + "/" + process.pid + "-" + Math.random().toString(36).slice(2), rows);
  } catch {
    writeSync(2, "\\n" + tag + rows + "\\n");
  }
});
`;

export function createProbe() {
  const dir = mkdtempSync(join(tmpdir(), "fb001-stat-")).replaceAll("\\", "/");
  return {
    argument: `--import=data:text/javascript,${encodeURIComponent(source(dir))}`,
    /** Totals for everything observed since the last call. */
    usage(stderr) {
      const rows = stderr
        .split("\n")
        .filter((line) => line.startsWith("FB_STAT "))
        .flatMap((line) => JSON.parse(line.slice(8)));
      for (const name of readdirSync(dir)) {
        rows.push(...JSON.parse(readFileSync(join(dir, name), "utf8")));
        rmSync(join(dir, name));
      }
      return {
        processes: rows.length,
        cpuMs: Math.round(rows.reduce((sum, row) => sum + row.cpuUs, 0) / 1000),
        peakKiB: rows.reduce((max, row) => Math.max(max, row.rssKiB), 0),
      };
    },
    remove: () => rmSync(dir, { recursive: true, force: true }),
  };
}
