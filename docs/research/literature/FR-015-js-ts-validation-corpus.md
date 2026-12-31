# FR-015 · Building an honest JS/TS corpus

## 1. Sources
- M. S. Rashid et al., "SWE-PolyBench", https://arxiv.org/abs/2504.08703
- A. Silva, N. Saavedra, M. Monperrus, "GitBug-Java", MSR 2024, https://arxiv.org/abs/2402.02961 (method model, Java)
- LLMorpheus threats section on BugsJS, https://arxiv.org/abs/2404.09952
- SWE-Bench Pro, https://arxiv.org/abs/2509.16941, with its audit ([FR-014](FR-014-leakage-and-benchmark-validity.md))

## 2. Version and read scope
Analyzed 2026-12-31. PolyBench v3 (23 Apr 2025): abstract, collection criteria, limitations. GitBug-Java v2 (6 Feb 2024): introduction and reproduction steps. No dataset was downloaded or run. The original BugsJS paper was not opened.

## 3. Problem
[ROADMAP](../../../ROADMAP.md) asks for an unseen, independently authored, cross-project corpus. Fault's published results rest on small synthetic fixtures.

## 4. Method
Surveyed what exists for JS/TS and how a reproducible benchmark is built.

## 5. Evidence (as reported)
- PolyBench: 2,110 instances including 1,017 JavaScript and 729 TypeScript, from repositories not used in SWE-bench.
- GitBug-Java: selects recent fixes through the project's own CI, keeps only those that reproduce offline and pass 5 executions, then curates by hand; 199 bugs.
- LLMorpheus authors could use only 4 BugsJS bugs reliably: old dependencies, incompatibility with current Node, flaky tests.

## 6. Limitations
Public repositories are probably in training data. Repository-level tasks rarely fit `evaluate`'s direct-call, dependency-free constraint ([VERIFICATION](../../VERIFICATION.md#limits-and-follow-up)), so most existing instances cannot be used as they are.

## 7. What Fault can learn
The binding constraint is Fault's own input model. A corpus filtered to fit it (pure exports) is a narrow population and must be described as such.

## 8. Implementation
A frozen protocol under `benchmarks/`: (1) candidate pure-function fixes from permissively licensed JS/TS repositories, merged after a stated date; (2) requirement written from the issue by someone who does not see the patch; (3) reproduce parent-fail / fix-pass 5 times offline; (4) publish counts of everything excluded and why; (5) store hashes before any run; keep a private slice.

## 9. Experimental validation
The corpus itself is validated by a second person re-deriving requirements for a sample and by two correct variants per task. Then run the experiments of FR-001, 003, 006, 008 and 009 on it.

## 10. Ouput article?
**Yes, the protocol and the exclusion funnel**, even if the corpus ends up small. A JS/TS specification-gap set with requirements written blind would be a useful contribution; search for existing ones again before claiming it is the first.
