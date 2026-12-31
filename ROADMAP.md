# ouput fault_ roadmap

Dates are intentions. A feature moves only after an experiment shows that it solves a real problem, and results are published when they are negative too.

## 0.1 · Install, try, understand

- [x] Independent evaluation with a control, private replay and an offline demo.
- [x] Static audit of weakened tests with an instruction per finding.
- [x] Reproducible packaging, a staged publish workflow and plugin manifests.
- [ ] Verified release on npm, GitHub Releases and the Actions Marketplace.

## 0.2 · Stronger evidence with less setup (30 to 60 days)

- [ ] **Run the original tests against the new code.** A patch that rewrites its own tests is currently judged by them. See [FR-113](docs/research/competitors/FR-113-base-test-replay.md).
- [ ] A documented recipe for keeping holdouts sealed in CI, with verdict-only feedback. See [FR-116](docs/research/competitors/FR-116-sealed-ci-holdouts.md).
- [ ] Verdict-only feedback with a count of how often a holdout was used ([FR-001](docs/research/literature/FR-001-holdout-query-budget.md)), and a control read from outside the repository ([FR-014](docs/research/literature/FR-014-leakage-and-benchmark-validity.md)).
- [ ] Expected errors and unchanged arguments in `evaluate`. Plain test files caught two faults it could not express ([FB-001](docs/research/benchmarks/FB-001.md)).
- [ ] Monorepos that test each package from its own folder. Fault runs one suite from the root and warns today. Copying large installed packages also needs to be faster.
- [ ] A `hook` that also sees broken code the agent has already committed.
- [ ] Holdout quality: does a set of examples reject plausible wrong implementations?
- [ ] Measure audit precision on public commit history before adding more rules.

## Later (90 days and beyond)

- [ ] `evaluate` for functions that need a build step or installed dependencies.
- [ ] Reports in the mutation-testing-elements format for existing viewers.
- [ ] An independently authored, unseen corpus from several projects before changing any ranking weight.
- [ ] Stronger execution isolation before considering hostile submissions.

## Not planned

- Competing with StrykerJS on the number of mutation operators.
- Letting learned history change a verdict.
- Telemetry, accounts or a required model.

Version 1.0 needs stable public interfaces, external users and at least one full compatibility cycle. [Engineering log](docs/progress.md) · [Research](docs/research/INDEX.md) · [Decisions](docs/decisions/README.md)
