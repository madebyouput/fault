# FR-120 · rekh-testguard

- **Relationship:** overlapping technique, different user (authors of agent tasks and evaluation sets).
- **Version analyzed:** 0.1.0 (npm, 2026-12-19).
- **Read on:** 2026-12-31. 1 star, MIT; npm reported 34 downloads for 2026-12-23..29.

## Sources

- [Repository](https://github.com/chhatrapalchoudhaary/rekh-testguard) · [npm](https://registry.npmjs.org/rekh-testguard)

## What it solves

Would a task's tests give full marks to a cheating or partial fix?

## Method

Runs tests with no fix and with the gold patch; applies tampering cheats (skip all, delete assertions, `exit 0`); removes the gold patch one hunk at a time; mutates the gold patch's added lines. Jest and Vitest; Docker when available. Scores 0-100.

## Evidence

README claims and bundled example, not executed. Mutations are regex-based (documented).

## Limitations

Needs a gold patch. The weighted score mixes unlike signals.

## What Fault can learn

**Hunk ablation** is a clear, cheap check Fault lacks: revert one hunk of the change and see whether anything notices. It finds untested parts of a diff that token mutation misses. Attacking your own gate with known cheats is also a good self-test.

## Concrete implementation

`fault check --diff --ablate-hunks`: for each source hunk, overlay the base version, run cases and suite with repeats, report `unneeded-hunk` when everything still passes. Report type errors and import failures as inconclusive. No composite score.

## How to validate

Two-hunk fixture where one hunk is untested; only that hunk is reported. Non-applying or syntax-breaking hunks are never counted as covered.

## Article-worthiness

**Low-medium.**
