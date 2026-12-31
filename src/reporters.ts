import { styleText } from "node:util";
import { type Report, reportFile } from "./report.js";
import { saveText } from "./safety.js";

function gates(r: Report) {
  if (!r.settings.fileThresholds) return [];
  if (!r.mutation?.files)
    return [
      {
        file: "file thresholds",
        status: "incomplete",
        detail: "No mutation results. Enable mutations and run a passing suite.",
      },
    ];
  return r.mutation.files.map((f) => ({
    file: f.file,
    status: f.status,
    detail: `${f.detected}/${f.detected + f.survived} detected · ${percent(f.score)} · minimum ${f.minScore}% · ${f.survived} survived${f.maxSurvivors === null ? "" : ` (limit ${f.maxSurvivors})`} · ${f.candidates} candidates`,
  }));
}
function percent(x: number | null) {
  return x === null ? "no data" : `${Number(x.toFixed(1))}%`;
}
function short(x: unknown) {
  const text = JSON.stringify(x) ?? "";
  return text.length > 120 ? `${text.slice(0, 117)}...` : text;
}
function clean(text: string) {
  return text.replace(/[\p{Cc}\p{Cf}]/gu, " ");
}
function html(text: string) {
  return clean(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
export function terminal(r: Report, verbose = false, color = false) {
  const { head, base, worktree } = r.environment.git;
  const tone = r.exitCode === 1 ? "red" : r.exitCode === 2 ? "yellow" : "green";
  const status = color ? styleText(tone, r.status) : r.status;
  const lines = [
    `ouput fault_  ${status}  ${r.id}`,
    `${base?.revision.slice(0, 8) ?? "no base"} -> ${head.revision.slice(0, 8)}${worktree ? " + working files" : ""}  ·  ${r.settings.profile}  ·  ${r.budget.durationMs} ms`,
  ];
  if (r.budget.reused) lines.push(`Cache       ${r.budget.reused.length} reused mutations`);
  if (r.settings.scan) {
    lines.push(
      `Scan        ${r.baseline?.runner} · ${r.settings.scan.added} new assertions`,
      ...r.settings.scan.notes.map((note) => `  ${clean(note)}`),
    );
  }
  if (r.baseline) {
    const o = r.baseline.outcomes[0];
    lines.push(
      `Suite       ${r.baseline.status}  ${o?.passed ?? 0}/${o?.total ?? 0} passed  ·  ${r.baseline.outcomes.length} runs`,
    );
    if (r.baseline.status !== "passed") lines.push(`  ${r.baseline.reason}`);
  }
  for (const c of r.cases) {
    const a = c.before[0],
      b = c.after[0];
    lines.push(`${c.id}  ${c.verdict}  ${c.criterion ?? "Compare outputs"}`);
    if (c.input && b?.actual !== undefined)
      lines.push(
        `  ${short(c.input)}  ${short(a?.actual) || "n/a"} -> ${short(b.actual)}${c.expected === undefined ? "" : `  expected ${short(c.expected)}`}`,
      );
    if (verbose || ["inconclusive", "flaky", "difference"].includes(c.verdict))
      lines.push(`  ${c.reason}`);
  }
  for (const p of r.properties) {
    lines.push(`${p.id}  ${p.verdict}  ${p.reason}`);
    if (p.result?.counterexample)
      lines.push(
        `  Input ${short(p.result.counterexample)}  ·  seed ${p.result.seed}  ·  path ${p.result.shrinkPath}`,
      );
  }
  if (r.mutation) {
    const { summary: m, results } = r.mutation;
    lines.push(
      `Mutations   ${m.detected}/${m.denominator} detected (${percent(m.score)})  ·  ${m.survived} survived  ·  ${m.excluded} excluded`,
    );
    if (m.additional)
      lines.push(
        `Added tests detect ${m.additional} more  ·  ${percent(m.augmentedScore)} on the same variants`,
      );
    const shown = results
      .filter((o) => verbose || o.status !== "detected")
      .slice(0, verbose ? results.length : 5);
    for (const row of shown) {
      const c = row.candidate;
      lines.push(
        `  ${c.file}:${c.line}:${c.column}  ${c.from} -> ${c.to}  ${row.status}${row.detectedBy ? `  ·  caught by ${row.detectedBy}` : ""}${row.review ? "  ·  review" : ""}`,
      );
      if (row.witness)
        lines.push(
          `    ${short(row.witness.args)}  ${short(row.witness.original)} -> ${short(row.witness.mutated)}`,
        );
      if (row.origin)
        lines.push(`    History ${row.origin.fix.slice(0, 10)}  ${row.origin.reason}`);
      if (row.ghost) lines.push(`    ${row.ghost.test} covered the range. ${row.ghost.suggestion}`);
      if (verbose || row.status === "inconclusive" || row.status === "timeout")
        lines.push(`    ${row.reason}`);
    }
    if (m.score !== null && r.settings.minScore !== null && m.score < r.settings.minScore)
      lines.push(
        `Below the ${r.settings.minScore}% threshold. Add assertions for the surviving variants.`,
      );
  }
  for (const c of r.memory)
    if (c.status === "review-required")
      lines.push(
        `Review saved regression ${c.id}. The contract or test for ${c.criterion} changed.`,
      );
  if (r.settings.fileThresholds && r.mutation?.files?.length === 0)
    lines.push("No file threshold matched the selected scope.");
  for (const g of gates(r)) lines.push(`File ${g.status}  ${clean(g.file)}  ${g.detail}`);
  for (const note of r.limitations)
    if (/^Not (?:run|copied|used): /.test(note)) lines.push(`Warning     ${note}`);
  if (r.budget.partial) {
    const hint = r.budget.pending.some((task) => /mutation\(s\)|limit|budget/.test(task));
    lines.push(
      `Partial     ${r.budget.pending.slice(0, 4).join(". ")}.${hint ? " Use --diff, or raise --max-mutants or --timeout." : ""}`,
    );
  }
  if (verbose)
    lines.push(
      `Resources   ${r.budget.processes} processes  ·  ${r.budget.iterations} iterations  ·  no model calls`,
      ...r.limitations,
    );
  lines.push(
    `Evidence    .missedcase/runs/${r.id}/${reportFile}`,
    `Replay      fault replay ${r.id}${r.settings.scan ? " --scan" : ""}`,
  );
  return lines.map((l, i) => (i === 0 ? l : clean(l))).join("\n");
}

export function markdown(r: Report) {
  const s = r.mutation?.summary;
  const { head, base } = r.environment.git;
  const lines = [
    `## ouput fault_ · ${r.status}`,
    "",
    `Run \`${r.id}\` on \`${head.revision}\`${r.environment.git.worktree ? " with working files" : ""}.`,
    `Base \`${base?.revision ?? "none"}\`. Profile \`${r.settings.profile}\` completed in ${r.budget.durationMs} ms.`,
    "",
    "| Observation | Result |",
    "| --- | --- |",
    ...(r.budget.reused ? [`| Reused mutations | ${r.budget.reused.length} |`] : []),
    `| Baseline | ${r.baseline?.status ?? "not selected"} |`,
    `| Verified fixes | ${r.cases.filter((c) => c.verdict === "verified-fix").length} of ${r.cases.length} cases |`,
    `| Property violations | ${r.properties.filter((p) => p.verdict === "violation").length} of ${r.properties.length} properties |`,
    `| Detected / executable | ${s ? `${s.detected} / ${s.denominator} (${percent(s.score)})` : "no data"} |`,
    `| Survivors / awaiting review | ${s?.survived ?? 0} / ${s?.review ?? 0} |`,
    `| Extra detections / exclusions | ${s?.additional ?? 0} / ${s?.excluded ?? 0} |`,
    `| Invalid / timeouts / flaky | ${s?.invalid ?? 0} / ${s?.timeouts ?? 0} / ${s?.flaky ?? 0} |`,
    `| Unexecuted variants | ${r.mutation?.unexecuted ?? 0} |`,
    ...(r.mutation
      ? [
          `| Mutation strategy | ${r.settings.strategy} |`,
          `| Executed variants linked to a historical origin | ${r.mutation.results.filter((m) => m.origin !== null).length} of ${r.mutation.results.length} |`,
        ]
      : [
          "| Mutation strategy | no data |",
          "| Executed variants linked to a historical origin | no data |",
        ]),
    "",
  ];
  if (r.budget.partial) lines.push("**Partial scope.** Check the pending work in the report.", "");
  if (r.settings.fileThresholds && r.mutation?.files?.length === 0)
    lines.push("No file threshold matched the selected scope.", "");
  for (const g of gates(r))
    lines.push(`- **${g.status}** \`${html(g.file).replaceAll("`", "")}\` · ${g.detail}`);
  if (r.settings.scan)
    lines.push(
      `Discovered ${r.settings.scan.added} new assertions. ${r.settings.scan.notes.length} discovery notes in the report.`,
      "",
    );
  for (const c of r.cases) lines.push(`- \`${html(c.id).replaceAll("`", "")}\` · ${c.verdict}`);
  lines.push(
    "",
    `See \`${reportFile}\` in the saved evidence. Replay with \`fault replay ${r.id}${r.settings.scan ? " --scan" : ""}\`.`,
  );
  return lines.join("\n");
}

// Inline brand/horizontal.svg so the report stays self-contained under its CSP.
const reportLogo = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-25 -14 945 138" width="945" height="138" role="img" aria-label="ouput fault_">
<g transform="translate(24 0) skewX(-12)" fill="#FBFCFF">
<path fill="#D6DEFF" fill-rule="evenodd" d="M40 12C19 12 10 21 10 35Q10 44 1 44V62Q10 62 10 71C10 85 19 94 40 94V72Q31 72 31 64Q31 56 22 53Q31 50 31 42Q31 34 40 34ZM93 12C114 12 123 21 123 35Q123 44 132 44V62Q123 62 123 71C123 85 114 94 93 94V72Q102 72 102 64Q102 56 111 53Q102 50 102 42Q102 34 93 34ZM-8 68H3V79H-8ZM0 84H11V95H0ZM-15 87H-8V94H-15Z"/>
<path fill="#D6DEFF" fill-rule="evenodd" d="M44 59H66V70H44ZM66 37H77V48H66ZM77 59H88V70H77Z"/>
<path transform="translate(137 0)" fill-rule="evenodd" d="M0 14H30V57Q30 68 39 68Q50 68 50 55V14H80V92H51V82Q43 94 26 94Q0 94 0 66Z"/>
<path transform="translate(223 0)" fill-rule="evenodd" d="M0 14H29V23Q38 12 53 12C72 12 86 26 86 52S72 94 52 94Q37 94 30 84V115H0ZM29 53Q29 70 43 70Q56 70 56 53Q56 36 43 36Q29 36 29 53Z"/>
<path transform="translate(313 0)" fill-rule="evenodd" d="M0 14H30V57Q30 68 39 68Q50 68 50 55V14H80V92H51V82Q43 94 26 94Q0 94 0 66Z"/>
<path transform="translate(396 0)" fill-rule="evenodd" d="M0 14H13V0H43V14H61V36H43V60Q43 69 53 69H61V92H40Q13 92 13 68V36H0Z"/>
<path transform="translate(496 0)" fill-rule="evenodd" d="M0 14H13Q14-8 41-8H63V8H51Q43 8 43 14H62V36H43V92H13V36H0Z"/>
<path transform="translate(560 0)" fill-rule="evenodd" d="M86 14H57V23Q48 12 33 12C14 12 0 26 0 52S14 94 34 94Q49 94 56 84V92H86ZM57 53Q57 70 43 70Q30 70 30 53Q30 36 43 36Q57 36 57 53Z"/>
<path transform="translate(652 0)" fill-rule="evenodd" d="M0 14H30V57Q30 68 39 68Q50 68 50 55V14H80V92H51V82Q43 94 26 94Q0 94 0 66Z"/>
<path transform="translate(739 0)" fill-rule="evenodd" d="M0-8H30V92H0Z"/>
<path transform="translate(772 0)" fill-rule="evenodd" d="M0 14H13V0H43V14H61V36H43V60Q43 69 53 69H61V92H40Q13 92 13 68V36H0Z"/>
<path transform="translate(-33 0)" fill="#D6DEFF" fill-rule="evenodd" d="M876 75H933V92H876Z"/>
</g>
</svg>`;

export function htmlReport(r: Report) {
  const body = terminal(r, true).split("\n").map(html).join("\n");
  const cases = r.cases
    .map(
      (c) =>
        `<details><summary><strong>${html(c.verdict)}</strong> ${html(c.criterion ?? c.id)}</summary><p>${html(c.reason)}</p><code>${html(c.test)}</code><pre>${html(JSON.stringify({ before: c.before, after: c.after }, null, 2))}</pre></details>`,
    )
    .join("");
  const variants =
    r.mutation?.results
      .map(
        ({ candidate: c, status, reason, witness }) =>
          `<details class="${status === "detected" ? "caught" : "remaining"}"><summary><strong>${html(status)}</strong> ${html(c.file)}:${c.line} <code>${html(c.from)} → ${html(c.to)}</code></summary><p>${html(reason)}</p>${witness ? `<pre>${html(JSON.stringify(witness, null, 2))}</pre>` : ""}</details>`,
      )
      .join("") ?? "";
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none';style-src 'unsafe-inline'"><title>ouput fault_ · ${html(r.id)}</title>
<style>
body{margin:0;background:#FBFCFF;color:#0C1539;font:450 1rem/1.55 Manrope,system-ui,sans-serif;overflow-wrap:anywhere}
.brand,main{max-width:64rem;margin:auto;padding:1.25rem clamp(1rem,5vw,4rem)}
header{background:#163DFF;color:#FBFCFF}
.brand{display:flex;align-items:center;justify-content:space-between;gap:1rem;flex-wrap:wrap}
.brand svg{display:block;width:min(16rem,100%);height:auto}
h1,h2{font-weight:800;line-height:1.2;letter-spacing:-.035em}
h1{font-size:clamp(2rem,5vw,3rem);margin:.75rem 0}
h2{font-size:1.4rem;margin:2.25rem 0 .5rem}
code,pre{font:14px/1.7 monospace}
pre{white-space:pre-wrap;background:#0C1539;color:#FBFCFF;padding:1rem}
details{border-bottom:1px solid #D6DEFF;padding:.85rem 0}
summary,label{cursor:pointer}
strong{color:#163DFF;margin-right:.6rem}
#hide{accent-color:#163DFF;margin:0 .5rem 0 0}
#hide:checked~.caught{display:none}
label{display:inline-block;padding:.6rem 0}
label:hover,summary:hover{text-decoration:underline}
:focus-visible{outline:2px solid #163DFF;outline-offset:3px}
@media print{header,pre{background:none;color:#0C1539}.brand path{fill:#163DFF}}
</style><header><div class="brand">${reportLogo}<code>${html(r.id)}</code></div></header>
<main><h1>Verification report</h1>${html(r.status)} · ${r.budget.durationMs} ms · ${r.cases.filter((c) => c.verdict === "verified-fix").length} verified fixes · ${r.mutation?.summary.survived ?? 0} surviving variants
${cases ? `<h2>Regression checks</h2>${cases}` : ""}
${variants ? `<section><h2>Mutation results</h2><input id="hide" type="checkbox"><label for="hide">Hide detected variants</label>${variants}</section>` : ""}
<details ${!variants && !cases ? "open" : ""}><summary>Full terminal report and replay command</summary><pre>${body}</pre></details></main></html>`;
}

export function junit(r: Report) {
  const rows: { id: string; status: "pass" | "failure" | "skipped"; reason: string }[] = [];
  if (r.baseline)
    rows.push({
      id: "original-suite",
      status:
        r.baseline.status === "passed"
          ? "pass"
          : r.baseline.status === "failed"
            ? "failure"
            : "skipped",
      reason: r.baseline.reason,
    });
  for (const c of r.cases)
    rows.push({
      id: c.id,
      reason: c.reason,
      status: ["regression", "persistent-failure"].includes(c.verdict)
        ? "failure"
        : ["inconclusive", "difference", "flaky"].includes(c.verdict)
          ? "skipped"
          : "pass",
    });
  for (const p of r.properties)
    rows.push({
      id: p.id,
      status: p.verdict === "violation" ? "failure" : p.verdict === "passed" ? "pass" : "skipped",
      reason: p.reason,
    });
  for (const g of gates(r))
    rows.push({
      id: `threshold/${g.file}`,
      reason: g.detail,
      status: g.status === "failed" ? "failure" : g.status === "passed" ? "pass" : "skipped",
    });
  if (r.settings.minScore !== null) {
    const score = r.mutation?.summary.score;
    rows.push({
      id: "minimum-score",
      status: score == null ? "skipped" : score < r.settings.minScore ? "failure" : "pass",
      reason: "Original mutation score threshold.",
    });
  }
  if (r.exitCode === 2 || r.budget.partial)
    rows.push({
      id: "scope",
      status: "skipped",
      reason: "Incomplete verification. See the JSON evidence.",
    });
  const cases = rows.map(
    (row) =>
      `  <testcase classname="MissedCase" name="${html(row.id)}">${row.status === "pass" ? "" : `<${row.status} message="${html(row.reason)}"/>`}</testcase>`,
  );
  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<testsuite name="${r.id}" tests="${rows.length}" failures="${rows.filter((r) => r.status === "failure").length}" skipped="${rows.filter((r) => r.status === "skipped").length}" time="${r.budget.durationMs / 1000}">`,
    ...cases,
    "</testsuite>",
  ].join("\n");
}

export function writeCI(root: string, r: Report) {
  saveText(root, "summary.md", `${markdown(r)}\n`);
  saveText(root, "junit.xml", `${junit(r)}\n`);
}
