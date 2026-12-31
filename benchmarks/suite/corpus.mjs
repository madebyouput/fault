import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";
import * as fc from "fast-check";
import { fileHash, frozenFile, frozenHash } from "./freeze.mjs";
import { checkProperty } from "./properties-run.mjs";

export const corpusDir = join(import.meta.dirname, "corpus");
const load = async (file) => (await import(pathToFileURL(file).href)).default;

export function verifyFrozen() {
  const expected = readFileSync(frozenFile, "utf8").trim();
  const actual = frozenHash();
  assert.equal(actual, expected, "Frozen specifications, holdouts or properties changed.");
  return actual;
}

export async function loadCorpus() {
  verifyFrozen();
  const modules = [];
  for (const id of readdirSync(corpusDir).sort()) {
    const dir = join(corpusDir, id);
    const frozen = JSON.parse(readFileSync(join(dir, "frozen.json"), "utf8"));
    const labels = await load(join(dir, "labels.mjs"));
    const files = readdirSync(join(dir, "impl")).sort();
    assert.deepEqual(
      files,
      ["reference.mjs", ...labels.candidates.map((c) => `${c.file}.mjs`)].sort(),
      `${id}: labels and implementation files differ`,
    );
    modules.push({
      ...frozen,
      dir,
      propertiesFile: join(dir, "properties.mjs"),
      properties: await load(join(dir, "properties.mjs")),
      domain: labels.domain,
      reference: join(dir, "impl", "reference.mjs"),
      candidates: labels.candidates.map((c) => ({ ...c, path: join(dir, "impl", `${c.file}.mjs`) })),
    });
  }
  return modules;
}

/** Digest of everything that is not frozen: labels and implementations. */
export function implementationHashes(modules) {
  return Object.fromEntries(
    modules.flatMap((m) =>
      [join(m.dir, "labels.mjs"), m.reference, ...m.candidates.map((c) => c.path)].map((path) => [
        `${m.id}/${path.slice(m.dir.length + 1).replaceAll("\\", "/")}`,
        fileHash(path),
      ]),
    ),
  );
}

const exported = async (path, name) => (await import(pathToFileURL(path).href))[name];

function invoke(fn, input) {
  const args = structuredClone(input);
  let outcome;
  try {
    outcome = { value: fn(...args) };
  } catch (error) {
    outcome = { threw: error?.constructor?.name };
  }
  return { ...outcome, unchanged: isDeepStrictEqual(args, input) };
}

export function satisfies(fn, row) {
  const actual = invoke(fn, row.args);
  if (row.throws) return actual.threw === row.throws;
  if (actual.threw) return false;
  if ("expected" in row && !isDeepStrictEqual(actual.value, row.expected)) return false;
  return !row.unchanged || actual.unchanged;
}

export async function failedProperties(module, fn, numRuns = 200) {
  const failed = [];
  for (const { name, property } of module.properties({ fc, assert, fn }))
    if ((await checkProperty(property, { seed: 1, numRuns })).failed) failed.push(name);
  return failed;
}

function satisfiesInZone(path, name, witness) {
  const code = `
    const { ${name}: fn } = await import(process.argv[1]);
    const { args, expected } = JSON.parse(process.argv[2]);
    console.log(JSON.stringify(fn(...args)) === JSON.stringify(expected));`;
  const child = spawnSync(
    process.execPath,
    ["--input-type=module", "-e", code, pathToFileURL(path).href, JSON.stringify(witness)],
    { encoding: "utf8", windowsHide: true, env: { ...process.env, TZ: witness.tz } },
  );
  assert.equal(child.status, 0, child.stderr);
  return child.stdout.trim() === "true";
}

/** Labels are checked independently of every measured arm. Returns per-candidate facts. */
export async function validate(modules, { samples = 5000 } = {}) {
  const facts = new Map();
  for (const m of modules) {
    const reference = await exported(m.reference, m.export);
    const rows = [...m.visible, ...m.holdout];
    assert(rows.every((row) => satisfies(reference, row)), `${m.id}: reference fails an example`);
    assert.deepEqual(await failedProperties(m, reference), [], `${m.id}: reference fails a property`);
    const inputs = await fc.sample(m.domain(fc), { seed: 7, numRuns: samples });
    for (const candidate of m.candidates) {
      const label = `${m.id}/${candidate.file}`;
      const fn = await exported(candidate.path, m.export);
      if (candidate.kind === "faulty") {
        const { witness } = candidate;
        if (witness.tz) {
          assert(satisfiesInZone(m.reference, m.export, witness), `${label}: reference in zone`);
          assert(!satisfiesInZone(candidate.path, m.export, witness), `${label}: no defect in zone`);
        } else {
          assert(satisfies(reference, witness), `${label}: reference fails the witness`);
          assert(!satisfies(fn, witness), `${label}: the witness does not show the defect`);
        }
      } else {
        for (const args of inputs)
          assert.deepStrictEqual(
            invoke(fn, args),
            invoke(reference, args),
            `${label}: differs from the reference on ${JSON.stringify(args)}`,
          );
        assert(rows.every((row) => satisfies(fn, row)), `${label}: control fails an example`);
        assert.deepEqual(await failedProperties(m, fn), [], `${label}: control fails a property`);
      }
      facts.set(label, {
        visiblePass: m.visible.every((row) => satisfies(fn, row)),
        holdoutPass: m.holdout.every((row) => satisfies(fn, row)),
      });
    }
  }
  return facts;
}
