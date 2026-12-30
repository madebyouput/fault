import { existsSync, readdirSync } from "node:fs";
import { z } from "zod";
import { readReport, runId } from "./report.js";
import { digest, inside, readJson, saveLocal } from "./safety.js";

const decision = z.strictObject({
  version: z.literal(1),
  run: runId,
  mutation: z.string().regex(/^M-[a-f0-9]{16}$/),
  revision: z.string().regex(/^[a-f0-9]{40}(?:[a-f0-9]{24})?$/),
  createdAt: z.iso.datetime(),
  provenance: z.literal("local-review"),
  confidence: z.literal("reviewer-judgment"),
  evidence: z.string().regex(/^[a-f0-9]{64}$/),
  classification: z.enum(["false-positive", "equivalent", "confirmed"]),
});
const directory = ".missedcase/dispositions";

// A reviewer annotates one observation. This never changes its score or future selection.
export function annotate(root: string, run: string, mutation: string, classification: string) {
  const report = readReport(root, run);
  const row = report.mutation?.results.find((r) => r.candidate.id === mutation);
  if (!row || !["survived", "equivalent-in-domain"].includes(row.status))
    throw new Error("Choose a survivor or domain equivalent from that run.");
  const entry = decision.safeParse({
    version: 1,
    run,
    mutation,
    classification,
    revision: report.environment.git.head.revision,
    createdAt: new Date().toISOString(),
    provenance: "local-review",
    confidence: "reviewer-judgment",
    evidence: digest(row),
  });
  if (!entry.success) throw new Error("Choose false-positive, equivalent or confirmed.");
  saveLocal(root, `dispositions/${digest(entry.data)}.json`, entry.data);
  return entry.data;
}

export function dispositions(root: string) {
  const dir = inside(root, directory);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => /^[a-f0-9]{64}\.json$/.test(f))
    .map((file) => {
      const entry = decision.safeParse(readJson(root, `${directory}/${file}`));
      if (!entry.success || `${digest(entry.data)}.json` !== file)
        throw new Error("Invalid review record. Restore the original disposition.");
      return entry.data;
    })
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}
