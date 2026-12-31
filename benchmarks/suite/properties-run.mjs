import * as fc from "fast-check";

/** fast-check 5 reports run details through a plugin; `assert` itself only rejects. */
export async function checkProperty(property, { seed, numRuns }) {
  let details;
  const capture = () => ({
    onAllRunsComplete(run) {
      details = run;
    },
  });
  try {
    await fc.assert(property, { seed, numRuns, plugins: [capture] });
  } catch (error) {
    if (!details) throw error;
  }
  return { failed: details.failed, counterexample: details.counterexample };
}
