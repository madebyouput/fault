# FR-006 · Differential patch testing: a difference is a question, not a verdict

## 1. Sources
- Y. Wang, M. Pradel, Z. Liu, "Are 'Solved Issues' in SWE-bench Really Solved Correctly? An Empirical Study", https://arxiv.org/abs/2503.15223
- S. Wu et al., "Patch correctness in automated program repair: A five-dimensional evidence framework and cross-benchmark audit from classical repair to coding agents", https://arxiv.org/abs/2611.10837

## 2. Version and read scope
Analyzed 2026-12-31. Wang et al. v2 (9 Sep 2025): introduction, PatchDiff method, correctness results, discussion, threats. The search result places it at ICSE 2026 (venue not independently verified). Wu et al. v1 (7 Nov 2026), technical report: abstract, introduction, and the sections on repository-level agents; it is a secondary audit, and its own dataset was not checked.

## 3. Problem
Patches that pass the benchmark tests may behave differently from what developers intended.

## 4. Method
PatchDiff compares a passing patch with the reference patch: it finds functions that reach the changed code from developer tests, asks an LLM for tests that behave differently on the two, and filters them. A sample of the differences is judged manually. Wu et al. code 33 studies on test exposure, behavioral scope, oracle basis, execution integrity and label adjudication.

## 5. Evidence (as reported)
- 877 plausible patches from three systems on SWE-bench Verified.
- 68 (7.8%) fail developer tests that SWE-bench does not run.
- 260 (29.6%) behave differently from the reference patch.
- Manual review of 77 sampled differences: **22 incorrect, 4 correct, 51 uncertain**, mostly because the issue did not specify the behavior. 11 of the 22 incorrect ones were not caught by all developer tests.
- Extrapolation gives an estimated 11.0% incorrect among plausible patches.
- Wu et al. argue a discrepancy and an adjudicated error must be recorded as separate labels.

## 6. Limitations
Python only; generator was GPT-4o-mini; the sample is drawn from suspicious patches; extrapolation assumes the errors are evenly spread. Two thirds of the reviewed differences could not be judged.

## 7. What Fault can learn
- `--control` today only validates the answer key: the control runs the same fixed examples. It also offers a second use: **execute generated inputs on control and candidate** and list disagreements.
- Disagreements must never fail the run by themselves. 51 of 77 were undecidable from the issue.
- "Run all the tests, not only the ones the change added" found errors at no modeling cost.

## 8. Implementation
`fault evaluate --explore N` (opt-in, evaluator only): generate up to N JSON inputs per export from declared generators (reuse the fast-check generators of [properties](../../properties.md)) with a fixed seed; run both revisions twice; report `discrepancies` with `status: "needs-review"`, the input and both outputs, in the private record only. Do not change `verdict` or `exitCode`. Once a reviewer adjudicates, the case moves into the holdout or into the accepted-behavior list. Replay must reproduce the list.

## 9. Experimental validation
On synthetic and historical pairs (control, mutant-or-agent patch) with adjudicated labels: count discrepancies per patch, the fraction a reviewer can decide, true errors found beyond the fixed holdout, and review minutes. A control that is not the same rule will flood the list; report that case too. Note that [McKeeman's differential testing and Evans–Savoia](../../research.md) already cover the idea.

## 10. Ouput article?
**Yes, after use on real JS/TS changes.** "A diff in behavior is not a bug". The technique is not original.
