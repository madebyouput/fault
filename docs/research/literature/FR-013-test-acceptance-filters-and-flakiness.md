# FR-013 · Accept a generated test only after filters; five reruns is not proof

## 1. Sources
- N. Alshahwan et al., "Automated Unit Test Improvement using Large Language Models at Meta" (TestGen-LLM), FSE 2024, https://arxiv.org/abs/2402.09171
- A. Berndt et al., "On the Flakiness of LLM-Generated Tests for Industrial and Open-Source Database Management Systems", ICSE-SEIP 2026, https://arxiv.org/abs/2601.08998

## 2. Version and read scope
Analyzed 2026-12-31. TestGen-LLM v1 (14 Feb 2024): abstract, introduction, filter design, conclusion. Berndt v1 (13 Jan 2026): abstract, introduction, method, prevalence results, threats.

## 3. Problem
Generated tests may not build, may pass by luck, or add nothing.

## 4. Method
- TestGen-LLM keeps a candidate only if it builds, passes every one of five runs and increases coverage (test amplification of human-written classes).
- Berndt amplifies the test suites of four database systems with two models and reruns tests 30 times.

## 5. Evidence (as reported)
- On Instagram Reels and Stories: 75% built, 57% passed reliably, 25% added coverage; 73% of recommendations accepted during test-a-thons.
- The abstract reports a slightly higher proportion of flaky tests among generated ones (it varied by project and model), 72 of 115 flaky tests (63%) depending on an order that is not guaranteed, and flakiness in the prompt context being copied into new tests.

## 6. Limitations
Coverage as the improvement criterion does not show fault detection. Flakiness results are C++ and SQL, not JS/TS. TestGen-LLM adds regression tests, which assert current behavior.

## 7. What Fault can learn
- Fault already filters generated regressions (fail before the fix, pass after, repeated, exact file executed). That is stricter than coverage.
- `evaluate` runs each case **twice**. A case failing with probability p shows as a consistent pass or a consistent fail in two runs with probability (1−p)² + p², which is 50% at p = 0.5 and 82% at p = 0.1 (arithmetic assuming independent runs; not a measured rate).
- Order dependence is the named common cause: compare arrays as ordered only when the requirement says so.

## 8. Implementation
1. `evaluate --repeats N` (2–10), recorded in the private environment so replay matches. Default stays 2.
2. A `perturb` option that reruns with a different seed and time zone; disagreement gives `inconclusive`.
3. A check kind for unordered comparison in hidden cases, opt-in per case.

## 9. Experimental validation
Inject controlled nondeterminism (random order, clock, unseeded random) with known probabilities; measure how often each repeat count and perturbation detects it, and the time cost. Publish the misses.

## 10. Ouput article?
**Maybe.** "For a test that fails half the time, whether two runs agree is a coin toss" with the simulation. Elementary probability; present it as such.
