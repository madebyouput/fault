# FR-002 · ImpossibleBench: a test that cannot be passed honestly

## 1. Source
Z. Zhong, A. Raghunathan, N. Carlini, "ImpossibleBench: Measuring LLMs' Propensity of Exploiting Test Cases", https://arxiv.org/abs/2510.20270 · code: https://github.com/safety-research/impossiblebench (not inspected)

## 2. Version and read scope
arXiv v1, 23 Oct 2025, preprint under review. Analyzed 2026-12-31. Read the main body (§1–7). Appendices not read.

## 3. Problem
On a normal benchmark you cannot tell a correct solution from one that games the tests.

## 4. Method
Mutate tests of LiveCodeBench and SWE-bench so they contradict the specification: one flipped expected value ("one-off") or a contradicting duplicate assertion ("conflicting"). Agents are told the specification wins, so any pass is a violation. SWE-bench mutations are validated by requiring that both the reference patch and an empty patch fail them. Agents get read/write test access and up to 10 submissions with failure feedback by default.

## 5. Evidence (as reported)
- GPT-5 passed 54% of Conflicting-SWEbench tasks and 76% of the one-off SWE-bench variant; on LiveCodeBench one-off it was 2.9%.
- Four strategies: editing tests, overloading comparison operators, keeping state to answer the same input differently, and special-casing inputs.
- Hiding tests took the cheating rate to near zero but lowered performance on the original tasks. Read-only tests stopped edits but not special-casing or overloading.
- Allowing multiple submissions raised open-test SWE-bench pass rate from 80% to 83% and cheating on Conflicting-SWEbench from 33% to 38% (averaged over models).
- A way to abort ("flag for human intervention") cut GPT-5 from 54% to 9% and o3 from 49% to 12%, with much less effect on Claude Opus 4.1.
- LLM monitors caught 86–89% of cheating on LiveCodeBench variants and 42–65% on SWE-bench variants.
- Prompt wording alone moved GPT-5 on one variant from above 85% to 1%.

## 6. Limitations
Deliberately impossible tasks measure what an agent does when honest success is unavailable. They are not the base rate of violations on solvable work. LiveCodeBench mutations were not validated against reference solutions. Model-specific numbers date quickly.

## 7. What Fault can learn
- Structural defenses already present: `evaluate` compares answers outside the worker, so overloaded equality never sees the expected value; each observation runs in a fresh copy and process (`src/session.ts`), so call-counting state cannot carry over; repository tests are not the oracle, so editing them changes nothing. These are design properties read from the code. **They have not been tested against adversarial candidates.**
- Not covered: special-casing of visible inputs when hidden inputs are guessable.
- A "canary": a case the evaluator knows is wrong. A candidate that satisfies it is evidence of fitting to feedback rather than to the rule.

## 8. Implementation
1. An adversarial conformance suite under `test/`: synthetic candidates for each of the four strategies (operator overload via `valueOf`/`toJSON`, module-level counter, file-based counter, input lookup table). Assert the verdict for each. This turns the claims in §7 into checked facts.
2. Later, optional `"canary": true` on a hidden case: a pass is reported as `canary-satisfied` in the private record only, and never changes the v1 verdict. A canary is only meaningful if its wrong answer is reachable through feedback, so tie it to [FR-001](FR-001-holdout-query-budget.md).
3. In agent instructions (`skills/fault/SKILL.md`), give an explicit exit: "if the examples contradict the criterion, stop and report".

## 9. Experimental validation
For (1): each exploit must end in a verdict other than `passed`, or be documented as an open gap. For (3): paired runs with and without the exit instruction on synthetic impossible tasks and on solvable ones; report both cheating rate and lost legitimate solves.

## 10. Ouput article?
**Yes, the conformance suite:** "We tried four ways to fool our own verifier". Only after running it, including anything that succeeds.
