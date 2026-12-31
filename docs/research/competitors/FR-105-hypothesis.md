# FR-105 · Hypothesis

- **Relationship:** different layer (Python). Complementary if Fault ever adds Python.
- **Version analyzed:** 6.179.0 (PyPI, 2026-12-25).
- **Read on:** 2026-12-31. GitHub API: 9,488 stars, pushed 2026-12-30.

## Sources

- [Repository](https://github.com/HypothesisWorks/hypothesis) · [PyPI](https://pypi.org/project/hypothesis/)
- [Replaying failures](https://hypothesis.readthedocs.io/en/latest/tutorial/replaying-failures.html) · [Stateful testing](https://hypothesis.readthedocs.io/en/latest/stateful.html)

## What it solves

Property-based and stateful testing for Python.

## Method

Generated examples, shrinking, rule-based state machines. Failures are saved to an example database and replayed; `@example` and `@reproduce_failure` replay manually.

## Evidence

Official replay and stateful pages read.

## Limitations

Local database entries and reproduction blobs are tied to the environment and strategy. No JS/TS. Holdout or control-revision workflow: not verified.

## What Fault can learn

Automatic persistence of the failing example with no extra command is the ergonomics to copy. Fault asks for `learn`, `report` and `replay` with explicit IDs.

## Concrete implementation

On a failing `check`, print one copy-paste replay line and, opt-in, write the shrunk public counterexample as a `node:test` file (the `generate` command already exists; offer it from the failure output). Never do this for holdout inputs.

## How to validate

A usability test with a scripted scenario: from a red run to a committed regression test, count commands before and after. Assert no hidden-case value appears in output.

## Article-worthiness

**Low.**
