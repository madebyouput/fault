# FR-107 · Blood

- **Relationship:** different layer (language and its own test tooling). Fault offers an experimental static audit on top. Not a competitor.
- **Version analyzed:** v0.0.28 (release 2026-12-30).
- **Read on:** 2026-12-31. GitHub API: 29,240 stars, created 2026-12-12, MIT. README calls it early pre-alpha with no backward compatibility before 1.0.

## Sources

- [Repository](https://github.com/anomalyco/blood) · [Testing guide](https://github.com/anomalyco/blood/blob/HEAD/docs/guide/testing.md)

## What it solves

A compiled language with tests, property testing and model checking built in.

## Method

`(seed: u64)` tests run seeds 0-7 by default; `--seeds`, `--fuzz`, `--replay`; `std.Tape` draws with shrinking; `pkg/verify` offers properties, differential comparison, model exploration and mutation checks (`verify.breaks(...).assert_caught()`); `ReachTracker` catches vacuous passes.

## Evidence

Testing guide read. The guide states that `try_*`, `simulate` and `verify.campaign` assert nothing and need `proof.assert_ok()`, which is what Fault's `blood-unchecked-proof` signal looks for. Fault's own packing and refund reproductions are described in `docs/VERIFICATION.md`; they were not re-run for this note.

## Limitations

Fast-moving syntax makes a tokenizer-based external audit fragile. Fault's audit does not follow aliases, helpers or method drivers, and says so. Blood's own lint may absorb these rules at any release, which would make the audit redundant (this is a risk, not an observed change).

## What Fault can learn

`ReachTracker` is a clean idea: declare what must be reached and fail if it is not. Also `verify.breaks`: a test proves it can fail.

## Concrete implementation

1. Pin the audited Blood version in the report output and warn when a repository pins a newer one.
2. Offer each confirmed rule upstream as a lint proposal (only with maintainer approval to file).
3. For JS/TS, a "reach assertion" for properties: a named condition that must be hit at least once or the property is `unevaluated`.

## How to validate

Re-run `examples/blood/packing.mjs` and `proof.mjs` on each new Blood release; keep failures and lint changes in the record.

## Article-worthiness

**Medium-high** for the narrow, reproducible finding that a discarded proof can leave a test green after a rename that silences lint. The repo already has `docs/articles/blood-rattle.md`; re-check prior art and the current release before publishing.
