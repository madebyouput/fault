# FR-111 · EvalPlus

- **Relationship:** different layer (LLM code-generation benchmark). Method reference for test augmentation.
- **Version analyzed:** v0.3.1 (2024-10-20, latest release noted in README). Repository last pushed 2025-10-02.
- **Read on:** 2026-12-31. GitHub API: 1,855 stars, Apache-2.0.

## Sources

- [Repository](https://github.com/evalplus/evalplus) · [NeurIPS 2023 paper](https://openreview.net/forum?id=1qvx610Cu7)

## What it solves

Original HumanEval and MBPP tests are too thin, so incorrect code passes.

## Method

Adds many more tests (README: HumanEval+ 80x, MBPP+ 35x) and EvalPerf for efficiency.

## Evidence

README read. Its changelog records repeated fixes to oracles, ground truths and contracts, and removal of broken MBPP+ tasks (399 → 378). Even curated hidden tests need correction.

## Limitations

Function-level Python tasks. Not for project pull requests. Low recent activity.

## What Fault can learn

- Version the holdout. When a case is wrong, fix it, bump a version and re-evaluate.
- The reference solution as oracle for generated inputs (differential testing) scales beyond hand-written cases.

## Concrete implementation

1. Optional `revisionLabel` in hidden files, stored in the private receipt (add without breaking the v1 schema; the current evaluator rejects unknown fields, so this needs a deliberate compatible change).
2. `fault design --differential --control REF`: generate inputs within a declared domain and keep those where a broken variant and the control differ, with evaluator-side storage only.

## How to validate

On a fixture with a known mutant, differential design must emit at least one distinguishing input, emit nothing for an equivalent mutant, and never print expected values.

## Article-worthiness

**Low.** Established work.
