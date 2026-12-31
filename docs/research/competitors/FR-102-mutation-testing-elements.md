# FR-102 · mutation-testing-elements and the report schema

- **Relationship:** complementary (interchange format and viewer).
- **Version analyzed:** `mutation-testing-elements` and `mutation-testing-report-schema` 3.9.0 (2026-07-27).
- **Read on:** 2026-12-31. GitHub API: 31 stars, pushed 2026-12-30, Apache-2.0. npm reported 9,674,395 downloads of the elements package for 2026-12-23..29 (includes transitive installs through Stryker).

## Sources

- [Repository](https://github.com/stryker-mutator/mutation-testing-elements)
- [Report schema](https://github.com/stryker-mutator/mutation-testing-elements/blob/master/packages/report-schema/src/mutation-testing-report-schema.json) · [npm](https://registry.npmjs.org/mutation-testing-report-schema)

## What it solves

One JSON shape for mutation results and web components that render it.

## Method

Root requires `schemaVersion`, `thresholds`, `files`. Each file requires `language`, `source`, `mutants`. Each mutant requires `id`, `mutatorName`, `location`, `status`, with status one of `Killed`, `Survived`, `NoCoverage`, `CompileError`, `RuntimeError`, `Timeout`, `Ignored`, `Pending`.

## Evidence

Schema read directly. StrykerJS 10.3.0 depends on version 3.8.4 of the schema and elements. No use of the format was found in Fault's `src/`; `fault report` emits text, JSON, Markdown, HTML and JUnit.

## Limitations

The schema requires full source text per file. Fault's MCP and audit outputs deliberately omit source. The format has no field for control revisions, holdout verdicts or repeat stability.

## What Fault can learn

A standard export gives an existing viewer and dashboard ecosystem for free and lowers the cost of trying Fault beside Stryker.

## Concrete implementation

- `fault report MC-ID --format mutation-json`, opt-in, with a warning that the file contains source.
- Mapping: detected → `Killed`; survived → `Survived`; timeout → `Timeout`; errored → `RuntimeError`; skipped or excluded → `Ignored`; unexecuted → `Pending`. Unstable results must not become `Killed`; map to `Pending` with the reason in `statusReason`.
- `thresholds`: derive from `--min-score`, otherwise documented defaults.
- Do not expose it through MCP.

## How to validate

Validate output with `ajv` (already a dev dependency) against the pinned schema, load it in the elements viewer, and test that an unstable mutant never counts toward the displayed score. Confirm MCP output is unchanged.

## Article-worthiness

**Low.** Interoperability work. Worth a changelog line.
