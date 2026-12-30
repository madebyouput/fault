// Run directly in Node's test process using --test-reporter.
export default async function* report(events) {
  const cases = [];
  for await (const { type, data } of events) {
    if (type !== "test:pass" && type !== "test:fail") continue;
    let verdict = "inconclusive";
    if (!data.skip && !data.todo) {
      if (type === "test:pass") verdict = "passed";
      else if (data.details.error?.cause?.code === "ERR_ASSERTION") verdict = "failed";
    }
    cases.push({ id: data.name, verdict });
  }
  yield JSON.stringify({ cases, controllerPeakKiB: process.resourceUsage().maxRSS });
}
