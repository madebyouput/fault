# FR-011 · Finding counterexamples by disagreeing variants

## 1. Source
K. Liu, Z. Chen, Y. Liu, J. M. Zhang, M. Harman et al., "LLM-Powered Test Case Generation for Detecting Bugs in Plausible Programs" (TrickCatcher), https://arxiv.org/abs/2404.10304

## 2. Version and read scope
arXiv v2, 31 May 2025. Analyzed 2026-12-31. Read introduction, the false-positive and ablation results, conclusion and limitations. The effectiveness tables were not extracted reliably, so only the headline ratios are used.

## 3. Problem
Programs that pass their tests still contain corner-case bugs, and there is no oracle.

## 4. Method
Ask a model for alternative versions of the program (guided by the program and specification, filtered with existing tests), ask for an input **generator** (not raw inputs), run everything and prefer inputs where variants disagree.

## 5. Evidence (as reported)
- On 366 human-written and 151 AI-generated plausible programs: recall, precision and F1 of 1.80×, 2.65× and 1.66× the best baseline.
- Writing inputs directly from constraints gave 40.10% invalid inputs; generators produced no invalid-input false positives on EvalPlus.
- On correct programs, up to 16× fewer false positives than baselines, but not zero; incorrect oracles remain.

## 6. Limitations
Contest-style programs with text input/output; two models (GPT-3.5-turbo, DeepSeek-V3); variants from similar models may share a mistake.

## 7. What Fault can learn
- Generate **generators**, and validate inputs against declared preconditions before running them.
- Disagreement picks the input. It does not pick the answer. Fault already has the pieces: fast-check generators, preconditions, repeated runs.

## 8. Implementation
Extend the exploration idea of [FR-006](FR-006-differential-patch-testing.md): allow `--explore` to take extra variant revisions or directories provided by the evaluator (other implementations of the same rule). Report inputs ordered by how many variants disagree. Each goes to a person, who writes the expected value. Never use majority vote as an expected value.

## 9. Experimental validation
Seeded bugs with known triggering inputs. Compare: control only, control + 3 variants, random generation. Measure inputs reviewed per real fault and faults missed because every variant agreed on the wrong answer.

## 10. Ouput article?
**No.** Useful engineering, nothing new to claim.
