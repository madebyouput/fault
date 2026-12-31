# FR-118 · AIgile Proof

- **Relationship:** overlapping. The closest published feature set found to Fault's evaluator story.
- **Version analyzed:** `aigile-proof` 0.2.0 (npm, 2026-12-21); package created 2026-12-11.
- **Read on:** 2026-12-31. 3 stars, Apache-2.0; npm reported 64 downloads for 2026-12-23..29.

## Sources

- [Repository](https://github.com/Gmark2000/AIgile-Proof) · [Proof documentation](https://github.com/Gmark2000/AIgile-Proof/blob/HEAD/docs/proof.md) · [npm](https://registry.npmjs.org/aigile-proof)

## What it solves

Agents mark their own work. It gates acceptance criteria with tests written by another role.

## Method

Stable criterion IDs; hash-sealed tests; holdout tests outside the repository; control runs that make each test fail to show the run is real; test-gaming scan; mutation checks for high risk; signed human approval; GitHub Action with holdouts from a secret; agent team for Claude Code, Codex and Copilot.

## Evidence

README and docs, **not executed**. The project says it is an early release, not evaluated in a controlled study, that control runs are not a sandbox and that local holdouts can be found by a process searching the disk. Its docs report self-run cheat-detection counts that nobody outside the project has repeated.

## Limitations

Large surface (a whole agile process) around the gate. Its "control run" checks that the harness can fail; it is different from Fault's known-good **revision** that validates the answer key.

## What Fault can learn

- Offer a harness-sanity control: force each case to fail once and require the failure to be observed. Fault has a known-good control but no forced-failure control in `evaluate`.
- Separate "who wrote the holdout" in the record (author role, exposure).
- Fault's advantage is small scope. Keep it.

## Concrete implementation

In `evaluate`, one extra internal probe per requirement comparing with a sentinel expected value that must be reported as failed; otherwise `inconclusive`. Optional `--broken REF` (FR-110) is the stronger form. Store `authorExposure` in the private record.

## How to validate

A candidate or runtime that makes comparisons always succeed must yield `inconclusive`. No change to passing runs' verdicts.

## Article-worthiness

**Low** as a comparison (both unproven). Cite it in any holdout article as parallel work.
