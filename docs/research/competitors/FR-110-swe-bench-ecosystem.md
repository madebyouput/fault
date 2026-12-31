# FR-110 · SWE-bench family and related evaluation research

- **Relationship:** different layer (model and agent evaluation). Source of methods and of evidence that test oracles fail.
- **Version analyzed:** SWE-bench repository (pushed 2026-09-18, 6,383 stars, MIT); papers as listed.
- **Read on:** 2026-12-31.

## Sources

- [SWE-bench](https://github.com/SWE-bench/SWE-bench)
- OpenAI, [Why SWE-bench Verified no longer measures frontier coding capabilities](https://openai.com/index/why-we-no-longer-evaluate-swe-bench-verified/) (2026-02-23)
- [UTBoost](https://arxiv.org/abs/2506.09289) (2025-06)
- [ImpossibleBench](https://arxiv.org/abs/2510.20270) (2025-10)
- [Spec-Test Coverage Gap](https://arxiv.org/abs/2611.31839) (2026-11, preprint)

## What it solves

Comparable scoring of agents on real repository issues with hidden fail-to-pass and pass-to-pass tests.

## Method

The model sees the issue and pre-fix repository, not the tests.

## Evidence (as reported by the authors, not reproduced here)

- **Too strict:** OpenAI audited a 27.6% subset of Verified that models often failed and reports at least 59.4% of the *audited* problems had test cases rejecting correct solutions, plus contamination. It stopped reporting Verified and recommended SWE-bench Pro.
- **Too weak:** UTBoost reports 36 instances with insufficient tests and 345 erroneous patches labelled as passed in the original SWE-bench.
- **Overspecified:** the STCG preprint flags 23% of Verified and 35% of Pro tasks, using LLM judges.
- **Gaming:** ImpossibleBench builds tasks where tests contradict the specification, so any pass implies a shortcut.

## Limitations

Python-centred, heavy containers, benchmark-specific. Not a tool a team runs on its own pull request.

## What Fault can learn

Hidden tests fail in **both directions**. Fault's `--control` guards against a wrong answer key only when the control is right; it does not detect hidden cases that encode an unstated choice. A `verification-gap` can be the evaluator's fault. Fault's README already says to review the rule; make it structural.

## Concrete implementation

1. **Two controls:** accept several `--control` revisions (or an alternative correct implementation). A hidden case that fails any accepted solution is reported as `overspecified-suspect` and the run is inconclusive.
2. **Null control:** `--broken REF` that must fail at least one hidden case; otherwise the holdout does not discriminate.
3. Require each hidden case to cite the criterion ID (already enforced) and let `doctor` list criteria with no visible boundary example.

## How to validate

Synthetic fixtures: (a) correct alternative behavior on an unspecified input; (b) a holdout that passes the unfixed code. Both must end inconclusive, never `verification-gap` or `passed`. Existing exit codes unchanged.

## Article-worthiness

**High** for a small, reproducible piece: "a hidden test can be wrong too; here is what a second control catches". Needs the feature and a frozen fixture first.
