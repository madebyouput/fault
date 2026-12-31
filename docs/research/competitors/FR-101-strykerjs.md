# FR-101 · StrykerJS (incl. incremental mode)

- **Relationship:** overlapping (JS/TS mutation testing). Far broader than Fault on mutation. No holdout or control-revision workflow found in the docs reviewed.
- **Version analyzed:** `@stryker-mutator/core` 10.3.0 (published 2026-12-27). Fault's comparator harness pins 10.2.0.
- **Read on:** 2026-12-31. GitHub API: 3,564 stars, pushed 2026-12-29, Apache-2.0.

## Sources

- [Repository](https://github.com/stryker-mutator/stryker-js) · [npm](https://registry.npmjs.org/@stryker-mutator%2Fcore)
- [Incremental mode](https://github.com/stryker-mutator/stryker-js/blob/HEAD/docs/incremental.md) · [Configuration](https://github.com/stryker-mutator/stryker-js/blob/HEAD/docs/configuration.md) · [Changelog](https://github.com/stryker-mutator/stryker-js/blob/HEAD/CHANGELOG.md)
- [Supported mutators](https://stryker-mutator.io/docs/mutation-testing-elements/supported-mutators/)

## What it solves

Measures whether a test suite notices injected changes in JavaScript and TypeScript.

## Method

Instruments source, runs a dry run, then tests mutants through runner plugins (Jest, Mocha, Jasmine, Karma, Cucumber, Tap, Vitest, command). Incremental mode (since 6.2) stores results in `reports/stryker-incremental.json` and reuses them after diffing mutated and test files. `--force` reruns in-scope mutants. `--mutate` accepts globs or line ranges. Interrupted runs save partial results.

## Evidence

- Mutator categories in the docs: arithmetic, array declaration, assignment, block statement, boolean literal, checked statement, conditional expression, equality, logical, method expression, object literal, optional chaining, regex, string literal, unary, update. 10.2.0 added a bitwise mutator (changelog). Fault has seven swap families: boundary, equality, logical, arithmetic, boolean, fallback, rounding (`src/mutation/operators.ts`).
- 10.3.0 adds TypeScript 7.1 native compiler API support to the TypeScript checker (changelog).

## Limitations (documented by Stryker)

Incremental mode does not see changes outside mutated and test files, dependency or environment changes, or `.snap` files. Test-change detection depends on the runner: full for Jest, Vitest, Cucumber; per-file for Mocha and Tap; names only for Jasmine and Karma; nothing for the command runner. Static mutants have no coverage, so test changes for them are not detected. PR/`since`-style scoping: not verified in the StrykerJS configuration docs.

## What Fault can learn

1. **Do not compete on operator count.** Fault's few operators are a real weakness against Stryker. Its distinct evidence is revision controls, repeat stability and unseen examples.
2. **Ingest Stryker output** instead of extending `operators.ts` indefinitely.
3. Publish a per-runner table of what invalidates Fault's incremental cache, as Stryker does.

## Concrete implementation

- `fault import-mutation <report.json>`: validate against mutation-testing-report-schema (FR-102), list `Survived` and `NoCoverage` mutants, and for each let an independent case be tried as an "additional detection" on the same patched bytes (join on a SHA-256 of the patched module, as `benchmarks/comparators/adapters.mjs` already does).
- Keep imported results labelled with their origin. Never merge them into Fault's own score.

## How to validate

- Run the existing comparator self-test on 10.3.0 and record matched, unmatched and lost mutants.
- Import a synthetic report and check that no imported mutant changes Fault's exit code or score.
- Adversarial check: edit a helper that is neither mutated nor a test file, run both incremental modes, and record whether each reuses stale verdicts. Fault's docs say any snapshotted file change invalidates reuse; test that claim side by side.

## Article-worthiness

**Medium.** "What an incremental mutation cache cannot see" is useful if run as a measured experiment. A feature comparison alone is not newsworthy, and Stryker's limits are already documented by its authors.
