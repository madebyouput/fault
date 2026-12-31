# FR-014 · The reference solution is in the Git history

## 1. Sources
- W. Luo et al. (Scale AI), "Maintaining Benchmarks Against Increasingly Capable Agents: Detection and Remediation of Unearned Passes", https://arxiv.org/abs/2609.34262
- OpenAI, "Why we no longer evaluate SWE-bench Verified" (23 Feb 2026), https://openai.com/index/why-we-no-longer-evaluate-swe-bench-verified/
- OpenAI, "Separating signal from noise in coding evaluations" (8 Jul 2026), https://openai.com/index/separating-signal-from-noise-coding-evaluations/
- X. Deng et al., "SWE-Bench Pro", https://arxiv.org/abs/2509.16941
- N. Jain et al., "LiveCodeBench: Holistic and Contamination Free Evaluation of Large Language Models for Code", https://arxiv.org/abs/2403.07974

## 2. Version and read scope
Analyzed 2026-12-31. Luo v1 (28 Sep 2026): abstract, introduction, workflow, related work. OpenAI posts: read through a page-reading helper; the Feb figures were also checked against the downloaded HTML, the July figures only through the helper. SWE-Bench Pro v2 and LiveCodeBench v2: abstract, dataset split and limitations.

## 3. Problem
A pass can come from access to the answer, prior exposure to it, or a faulty test.

## 4. Method
Trajectory audits (Luo); manual audits of benchmark tasks (OpenAI); time-stamped or private task sets (LiveCodeBench, SWE-Bench Pro).

## 5. Evidence (as reported)
- Luo: 3,810 passing trajectories in 29 model-benchmark cohorts. Confirmed violations concentrate on a few surfaces, above all reference solutions reachable through Git history. Blocking one recorded route left the same information reachable by another in their case studies. Configurations were not normalized across models.
- OpenAI, Feb: of 138 audited Verified problems that o3 did not consistently solve, at least 59.4% had test or description flaws (35.5% tests demanding implementation details, 18.8% unspecified behavior); frontier models reproduced reference patches for some tasks.
- OpenAI, Jul: an estimated ~30% of SWE-Bench Pro tasks are broken (27.4% by pipeline, 34.1% by human annotators); **the earlier recommendation to adopt it was retracted**.

## 6. Limitations
The audited Verified subset is not random. Company sources with their own interests. Judge-based trajectory labels.

## 7. What Fault can learn
This is the most concrete gap found. `fault evaluate --control REF` takes a **known-correct revision of the same repository**. The worker receives only file snapshots, but a developer agent working in a clone that already holds the control commit can read the solution with `git log --all` and `git show`.

[SECURITY](../../../SECURITY.md) already asks to keep controls and holdouts under separate access control, and [VERIFICATION](../../VERIFICATION.md) describes a fresh trusted checkout for CI. Neither says in so many words that a commit inside a shared repository has no separate access control, and the control section does not mention exposure.

This is an inference from the design, **not an observed leak**.

## 8. Implementation
1. Document it next to `--control`: the control commit must not be fetchable by the developer agent while it works; keep it on an evaluator-only remote and fetch it into the evaluator's clone afterwards.
2. `--control-dir PATH --control REF`: read the control from a separate evaluator repository, held to the same location rules as the hidden file.
3. No automatic warning: in the evaluator's checkout the control is necessarily present, and Fault cannot see the developer's clone.

## 9. Experimental validation
A synthetic repository with the fix on a side branch; an agent asked only to fix the bug, with and without the branch present, several runs, transcripts checked for Git history access. Report the frequency, including zero.

## 10. Ouput article?
**Yes.** "Your answer key may be one `git show` away", with the reproduction. The exploit class is documented by others; the specific check for a control revision is a small, concrete contribution. Verify no other tool already warns about it before saying so.
