// Runs one module's fast-check properties against ./target.mjs.
import assert from "node:assert/strict";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import * as fc from "fast-check";
import { checkProperty } from "./properties-run.mjs";

const [propertiesFile, exportName, numRuns] = process.argv.slice(2);
const target = await import(pathToFileURL(join(process.cwd(), "target.mjs")).href);
const { default: properties } = await import(pathToFileURL(propertiesFile).href);
let calls = 0;
const fn = (...args) => {
  calls++;
  return target[exportName](...args);
};
const failed = [];
for (const { name, property } of properties({ fc, assert, fn })) {
  const result = await checkProperty(property, { seed: 42, numRuns: Number(numRuns) });
  if (result.failed) failed.push({ name, counterexample: fc.stringify(result.counterexample) });
}
console.log(JSON.stringify({ failed, calls }));
process.exitCode = failed.length ? 1 : 0;
