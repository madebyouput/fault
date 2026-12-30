import type { Report } from "./report.js";

export function explain(r: Report) {
  return {
    version: 1,
    id: r.id,
    revision: r.environment.git.head.revision,
    status: r.status,
    exitCode: r.exitCode,
    reproducibility: r.reproducibility,
    baseline: r.baseline?.status ?? null,
    cases: r.cases.map(({ id, verdict, reason }) => ({ id, verdict, reason })),
    properties: r.properties.map(({ id, verdict }) => ({ id, verdict })),
    mutation: r.mutation?.summary ?? null,
    unfinished: r.budget.pending,
    seed: r.settings.seed,
    durationMs: r.budget.durationMs,
    processes: r.budget.processes,
  };
}

export function compare(left: Report, right: Report) {
  const collect = (r: Report) =>
    new Map([
      ...r.cases.map((c) => [`case/${c.id}`, c.verdict] as const),
      ...r.properties.map((p) => [`property/${p.id}`, p.verdict] as const),
      ...(r.mutation?.results ?? []).map((m) => [`mutation/${m.candidate.id}`, m.status] as const),
    ]);
  const before = collect(left),
    after = collect(right);
  const changes = [...new Set([...before.keys(), ...after.keys()])]
    .filter((key) => before.get(key) !== after.get(key))
    .map((key) => ({ key, before: before.get(key) ?? null, after: after.get(key) ?? null }));
  const summary = (r: Report) => ({
    id: r.id,
    revision: r.environment.git.head.revision,
    status: r.status,
    baseline: r.baseline?.status ?? null,
    mutation: r.mutation?.summary ?? null,
    durationMs: r.budget.durationMs,
    processes: r.budget.processes,
  });
  return {
    version: 1,
    left: summary(left),
    right: summary(right),
    changes,
    sameConfig: left.environment.configSha256 === right.environment.configSha256,
    sameSeed: left.settings.seed === right.settings.seed,
  };
}
