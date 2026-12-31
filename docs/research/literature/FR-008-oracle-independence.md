# FR-008 · "Independent" reviewers can share the same mistake

## 1. Sources
- M. Konstantinou, R. Degiovanni, M. Papadakis, "Can we find bugs using LLM-generated oracles?", https://arxiv.org/abs/2410.21136
- E. Kim, A. Garg, K. Peng, N. Garg, "Correlated Errors in Large Language Models", ICML 2025, https://arxiv.org/abs/2506.07962

N-version programming research (Knight and Leveson, 1986) is the classic warning about assuming independent failures. **It was not opened for this review** (the author copy did not download), so no figure from it is used.

## 2. Version and read scope
Analyzed 2026-12-31. Konstantinou et al. v2 (5 Oct 2026): abstract, discussion, threats. Kim et al. v1 (9 Jun 2025): introduction, research questions, LLM-as-judge discussion.

## 3. Problem
A second model that writes the expected outputs may repeat the implementation's error or the author model's misreading.

## 4. Method
- Konstantinou et al.: 24 Java repositories (including GitBug-Java to limit leakage); LLMs classify and generate assertions on correct and on mutated code.
- Kim et al.: agreement between wrong answers across more than 350 models on leaderboard questions and resume screening.

## 5. Evidence (as reported)
- LLM oracles tend to follow what the code does. Classification accuracy of correct assertions drops when the code shown is buggy; the pattern persisted with a reasoning model (accuracy fell 18.65 to 27.06 points by prompt variant) and with prompts warning that the code may be wrong. Documentation and meaningful names helped.
- On one leaderboard set, two models that both err give the same wrong answer about 60% of the time, against 33% if wrong choices were random. More accurate models had **more** correlated errors, even across providers.

## 6. Limitations
Java oracles and multiple-choice questions; neither measures JS/TS holdout authoring. Correlation on benchmark questions is not a rate of shared specification misreadings.

## 7. What Fault can learn
- Fault's rule that the reviewer sees the contract but **not** the patch or repository is supported by the first study.
- Using a different vendor's model as reviewer does not buy independence by itself. The main lever is different information: requirement text, decision tables, domain examples from a person.
- `review` records visibility; it cannot record shared priors.

## 8. Implementation
Extend the holdout metadata (version 2 schema) with `author: human|model|table`, optional model identifier, and `saw: ["criterion", "interface"]`. All self-reported, shown in the private record and labeled unverified. Prefer `fault design` tables where the rule is enumerable. When the reviewer disagrees with the control, mark the case for a human instead of picking a side.

## 9. Experimental validation
Same specifications, holdouts from: the author model, a second vendor's model, a person, and a decision table. Count wrong expected values (against an adjudicated key), seeded faults caught, and **faults missed by all model-authored sets**. No claim of independence without that last number.

## 10. Ouput article?
**Yes, with data.** "A second model is not a second opinion" for JS/TS holdouts would be a useful measurement if it is actually run. The two underlying findings are not Ouput's.
