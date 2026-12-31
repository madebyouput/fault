# FR-001 · Every answer about a holdout spends it

## 1. Sources
- A. Blum, M. Hardt, "The Ladder: A Reliable Leaderboard for Machine Learning Competitions", https://arxiv.org/abs/1502.04585
- C. Dwork, V. Feldman, M. Hardt, T. Pitassi, O. Reingold, A. Roth, "Generalization in Adaptive Data Analysis and Holdout Reuse", https://arxiv.org/abs/1506.02629
- M. Bertran, A. Roth, Z. S. Wu, "What Fits (Into Few Tokens) Doesn't Overfit: Compression and Generalization in ML Research Agents", https://arxiv.org/abs/2606.11045

## 2. Version and read scope
Analyzed 2026-12-31. Ladder v1 (Feb 2015): abstract, introduction, algorithm figure. Thresholdout v2 (Sep 2015): abstract and the Thresholdout description. Bertran et al. v1 (Jun 2026, preprint): abstract and introduction. Proofs and experiments were not checked.

## 3. Problem
A holdout stays unbiased only until answers about it influence the next candidate. A coding agent that sees "2 hidden cases failed", edits and resubmits is running an adaptive loop against the holdout.

## 4. Method
- The Ladder releases a new score only when a submission beats the previous best by more than a significance threshold, and rounds it. Its worst-case error grows with the logarithm of the number of submissions.
- Thresholdout answers most queries with a single bit ("training and holdout agree") and adds noise when they do not.
- Bertran et al. give research agents only one bit per submission (better than the running best or not) and report that this compressed feedback did not reduce held-out performance on their 8 datasets.

## 5. Evidence
The guarantees in the first two papers are proofs for statistical estimation on i.i.d. samples.

## 6. Limitations
Those assumptions do **not** hold for Fault: hidden cases are hand-picked examples, not an i.i.d. sample, and a single boundary case can be recovered from a few yes/no answers. No theorem from these papers carries over. What carries over is the accounting: count the queries and limit what each one reveals. Bertran et al. study ML model search, not program repair.

## 7. What Fault can learn
`fault evaluate` prints per-requirement `passed`/`failed`/`inconclusive` counts for hidden examples (`src/evaluate.ts`). Nothing counts how often one holdout file has been used. [VERIFICATION](../../VERIFICATION.md) already advises limiting retries and replacing disclosed cases, but leaves both to the operator. This is the gap between the documented discipline and the tool.

## 8. Implementation
1. An opt-in evaluator ledger outside the checkout (same path rules as `--record`), keyed by the SHA-256 of the holdout file: append candidate revision, verdict and time for each run.
2. Report `holdout: { exposures: N, distinctRevisions: M }` in the private JSON. Warn above a configured budget. Never include the holdout digest in the public output.
3. `--feedback verdict|requirement|counts`. `verdict` prints only the overall verdict and exit code; `counts` is today's behavior and stays the v1 default so the schema and exit codes do not change.
4. After the budget, return `inconclusive` with a reason such as "holdout spent". This changes verdict semantics, so it needs a new opt-in flag.

A local ledger does not stop an operator from deleting it. It records honest use.

## 9. Experimental validation
Synthetic tasks with known boundary bugs, a fixed agent and model, at most 10 attempts, three arms: full counts, per-requirement verdict, overall verdict only. Measure on a second never-queried holdout: (a) pass rate, (b) how often the candidate special-cases inputs, (c) attempts to a correct solution. Pre-register the arms. Repeat with several seeds; report all runs, including those where less feedback hurts legitimate repair (ImpossibleBench, [FR-002](FR-002-impossiblebench.md), reports that feedback loops raise both pass rate and cheating).

## 10. Ouput article?
**Yes.** "How many times can you ask a hidden test?" with a reproducible demonstration that recovers a threshold from pass/fail answers. Do not claim the Ladder guarantees apply.
