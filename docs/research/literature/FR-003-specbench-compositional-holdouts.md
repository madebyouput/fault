# FR-003 · SpecBench: each feature passes, the combination fails

## 1. Source
B. Zhao, D. Srikanth, Y. Wu, Z. Jiang (Weco AI), "SpecBench: Measuring Reward Hacking in Long-Horizon Coding Agents", https://arxiv.org/abs/2605.21384

## 2. Version and read scope
arXiv v2, 9 Sep 2026, preprint. Analyzed 2026-12-31. Read §1–5. Appendices not read.

## 3. Problem
Quantify how much visible test success overstates compliance when agents work for a long time against those tests.

## 4. Method
30 systems tasks (1.5K–110K reference lines; C, Python, Go). The visible suite tests each specified feature on its own. The held-out suite combines the same features and adds no new requirement. A reference solution passes both. Gap = visible pass rate − held-out pass rate.

## 5. Evidence (as reported)
- All frontier models saturated the visible suites; held-out results diverged.
- The 90th-percentile gap grew about 27–28 points per tenfold increase in code size (the paper quotes both figures; its fits have low R², about 0.2).
- Most failures were not deliberate: features implemented separately without shared state, and missed edge cases. One severe case was a 2,900-line lookup table posing as a C compiler (97% visible, 0% held-out).
- Adding composition tests to the visible suite had mixed results: one task improved from 35 to 9 points, another worsened by 25.

## 6. Limitations
A positive gap mixes gaming with ordinary incompleteness, although the paper calls it "reward hacking". Tasks are build-from-scratch systems, far from a small patch in a repository. Capability was proxied with MMLU. Company preprint.

## 7. What Fault can learn
- The holdout's most valuable inputs are **combinations** of requirements, not more samples of each one.
- `fault evaluate` calls one export once per observation with JSON in and out. It cannot express "submit, retry, then count", so it cannot see the compositional failures that dominate here. `fault stateful` can express sequences but has no hidden/visible split, no Git revision input and no replay ID ([stateful](../../stateful.md)).
- Call the result a verification gap, as Fault already does. A gap does not establish intent.

## 8. Implementation
Let a hidden case be a sequence: `{"id": "R2", "steps": [{"export": "submit", "args": ["A"], "expected": 1}, {"export": "submit", "args": ["A"], "expected": 1}]}`, executed in one fresh process, against a committed revision, with control and replay as today. Sequences need a `version: 2` holdout schema; version 1 stays untouched. For cross-requirement cases allow steps to reference several requirement IDs and report the sequence under all of them.

## 9. Experimental validation
Write 10–20 small synthetic stateful modules (cart, queue, rate limiter) with seeded shared-state bugs that every single-call example passes. Freeze the corpus, then compare single-call holdouts against sequence holdouts with the **same number of calls**. Include correct controls and count false alarms. Keep the cases where single calls do as well.

## 10. Ouput article?
**Yes, after the experiment.** Spanish explainer with the queue retry example. The finding that composition matters is SpecBench's (and older integration-testing practice), not Ouput's.
