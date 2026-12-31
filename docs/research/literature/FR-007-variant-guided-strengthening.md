# FR-007 · Strengthen a suite with plausible wrong variants, and check it still accepts right ones

## 1. Sources
- B. Yu et al., "SWE-ABS: Adversarial Benchmark Strengthening Exposes Inflated Success Rates on Test-based Benchmark", https://arxiv.org/abs/2603.00520
- C. Li, Y. Xu, Z. Wang, S. H. Tan, T.-H. Chen, "Probe to Generate: Program Variant-Guided Test Augmentation for Repository-Level Repair Benchmarks" (PROBE), ASE 2026, https://arxiv.org/abs/2604.01518

## 2. Version and read scope
Analyzed 2026-12-31. SWE-ABS v1 (28 Feb 2026), preprint: introduction, method, result tables, limitations. PROBE v2 (6 Aug 2026): introduction, related work, motivating example, method overview, results for RQ3–RQ4, threats.

## 3. Problem
Benchmark tests written for one pull request do not reject plausible wrong patches.

## 4. Method
Both mutate the **reference patch** into plausible wrong variants, keep the variants that survive the existing tests, and generate tests that pass the reference and fail a survivor. PROBE also drops tests that fail on behavior-preserving rewrites of the reference. SWE-ABS adds coverage-guided tests over a program slice and uses three LLMs to vote on equivalence and relevance.

## 5. Evidence (as reported)
- SWE-ABS: 19.78% (2,184 of 11,041) of previously passing patches from 30 agents are rejected; the top agent drops from 78.80% to 62.20%. It reports 53 of 500 instances (10.6%) where added tests rejected valid alternatives, and revised them.
- PROBE: 77% of SWE-bench Verified instances had a surviving variant; 1,014 validated tests over 211 instances; top-10 agents lose 4.2–9.0 points; 329 previously passing patches rejected against 129 for UTBoost, only 14 shared. The behavior-preserving filter removed 23% of candidate tests. In 66 sampled rejections the authors found all the patches invalid (one ambiguous rejection noted in threats).

## 6. Limitations
Python benchmarks, reference patch required, LLM-based generation and equivalence judgments, preprint/benchmark setting. SWE-ABS's text rounds its rates inconsistently. The 10.6% is measured on tasks, not on patches.

## 7. What Fault can learn
- Fault already gates an added case on the control and on a surviving mutant. It lacks the third gate: **does the new test still accept a different correct implementation?** Without it, a generated regression can lock in an incidental choice.
- Survivors are a to-do list for the holdout author, not for the developer agent: variants and the cases that kill them are private.
- Two strengthening methods found largely different errors. Report overlap when comparing methods.

## 8. Implementation
1. Let the evaluator supply `--accept REF` (repeatable): known-correct alternative revisions that every hidden case must pass, run like the control. A failure means the case over-constrains: `inconclusive`, exit 2.
2. A private `fault holdout-check`: run the holdout against mutants of the control and list the survivors by operator and line.

## 9. Experimental validation
For each synthetic requirement write two correct implementations in different styles and several wrong ones. Measure how often a holdout built against one reference rejects the other, with and without `--accept`, and the wrong implementations caught before and after filling survivor gaps.

## 10. Ouput article?
**Maybe.** "Your new test can be too strict" with two correct implementations. The method is PROBE's and SWE-ABS's.
