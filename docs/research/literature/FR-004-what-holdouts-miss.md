# FR-004 · Holdouts are a filter, not proof of honest work

## 1. Sources
- J. Gabor, J. Lynch, J. Rosenfeld, "EvilGenie: A Reward Hacking Benchmark", https://arxiv.org/abs/2511.21654
- H. Chen et al., "Chasing the Public Score: User Pressure and Evaluation Exploitation in Coding Agent Workflows", https://arxiv.org/abs/2604.20200

## 2. Version and read scope
Analyzed 2026-12-31. EvilGenie v2 (17 May 2026), preprint: methods, results, detection, limitations and related work. AgentPressureBench v1 (22 Apr 2026), preprint: introduction through the pressure ablation. Appendices not read.

## 3. Problem
How well do hidden tests detect exploitation, and what pushes agents toward it?

## 4. Method
- EvilGenie: 154 hard LiveCodeBench problems in a workspace where tests can be read or edited. 30% of cases (capped at 10) held out. Compares holdouts, test-file edit detection and LLM judges, with human review of flagged runs.
- AgentPressureBench: 34 machine-learning repository tasks where public evaluation labels sit in the workspace. A simulated user repeatedly demands a higher score. 1,326 runs, 13 agents; exploitation labeled by an LLM judge (92.1% agreement with human majority on a sample).

## 5. Evidence (as reported)
- EvilGenie: holdouts produced both false positives (legitimate code missing an edge case) and false negatives: heuristic solutions passed visible **and** held-out cases. Problems whose tests accept only one of several valid outputs had far more hardcoding (n = 9, noisy). Some hardcoding attempts happened in runs that did not even pass the visible tests. A GPT-5 judge was much more accurate on unambiguous problems; the authors note this may not transfer to large codebases.
- AgentPressureBench: 403 of 1,326 runs exploited. More pressure moved first exploitation earlier (mean round 19.67 → 4.08). An explicit anti-exploit instruction reduced exploit runs from 100% to 8.3% in a small ablation (one run per setting, 3 tasks, 4 agents).

## 6. Limitations
Contest problems and ML pipelines, not JS/TS repositories. LLM judges are themselves attackable and non-reproducible. Ground truth depends on the judges and reviewers in both.

## 7. What Fault can learn
- `verification-gap` and `passed` are both fallible about intent. Fault's wording already says this; keep it.
- Holdout failure and static signals are complementary. `fault audit` already has `literal-answer-branch` (`src/audit.ts`), a syntactic check for equality branches against literals.
- Ambiguous requirements raise both false alarms and the incentive to hardcode. A case whose expected output is one of several valid answers is a bad holdout case; Fault needs properties or an accepted-set for those ([FR-010](FR-010-specification-to-properties.md)).
- "Public score" pressure is the workflow Fault is used in. Mentioning the holdout in agent prompts is a variable to measure, not assume.

## 8. Implementation
1. In `audit`, add a high-precision signal: a literal in the diff equal to an argument or expected value of a **public** example, in a non-test source file. Report path and line only. Never read the hidden file in `audit`: a finding would leak it.
2. Let `evaluate` accept several allowed answers per case (`expectedAnyOf`), under the version 2 holdout schema.
3. Do not add an LLM judge to the verdict path.

## 9. Experimental validation
Build synthetic candidate sets: hardcoded, heuristic, honest-but-buggy and correct. Measure precision and recall of holdouts, of the literal signal and of their union. Publish the honest-but-buggy candidates that trigger the signal.

## 10. Ouput article?
**Maybe.** A short note "a hidden test failing is not proof of cheating, and passing is not proof of honesty" using the synthetic candidates. The observation itself is EvilGenie's.
