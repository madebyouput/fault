# FR-009 · LLM-written mutants, and the ones that change nothing

## 1. Sources
- F. Tip, J. Bell, M. Schäfer, "LLMorpheus: Mutation Testing using Large Language Models" (JavaScript), https://arxiv.org/abs/2404.09952
- C. Foster et al., "Mutation-Guided LLM-based Test Generation at Meta" (ACH), https://arxiv.org/abs/2501.12862
- Z. Tian et al., "Large Language Models for Equivalent Mutant Detection: How Far Are We?", ISSTA 2024, https://arxiv.org/abs/2408.01760

## 2. Version and read scope
Analyzed 2026-12-31. LLMorpheus v2 (7 Mar 2025): introduction, motivating examples, equivalence discussion, threats. ACH v1 (22 Jan 2025): introduction, architecture, deployment and equivalence sections. Tian v1 (3 Aug 2024): abstract, research-question summaries, threats.

## 3. Problem
Fixed operators miss real mistakes; equivalent mutants waste review time and distort scores.

## 4. Method
- LLMorpheus replaces code fragments with placeholders and asks a model what could go there; runs on StrykerJS; 13 JS/TS packages.
- ACH generates a few concern-specific mutants of Kotlin classes, filters equivalents with an LLM, then generates tests that kill the rest; engineers review tests only.
- Tian et al. compare equivalence detectors on 3,302 Java method-level pairs.

## 5. Evidence (as reported)
- LLMorpheus produces faults StrykerJS cannot (property access, function calls). Of surviving mutants with codellama-34b, 78% changed behavior and 20% were equivalent. About 40% of 105 equivalent mutants followed simple patterns (`!= null` rewrites, `substring`/`slice` swaps, inert regex flags, extra arguments). Several models varied between runs even at temperature 0.
- ACH: 9,095 mutants and 571 tests from 10,795 classes; engineers accepted 73% of reviewed tests and judged 36% privacy-relevant. The equivalence detector had precision 0.79 and recall 0.47, rising to 0.95 and 0.96 after simple preprocessing such as stripping comments the generator had added.
- Tian et al.: fine-tuned code embeddings did best; prompting alone did not reach comparable performance.

## 6. Limitations
ACH's equivalence study uses weak mutation and manual labels; LLM-generated mutants are not reproducible without storing them; Java equivalence results say nothing direct about JS/TS. Training data may include the studied packages (acknowledged by LLMorpheus).

## 7. What Fault can learn
- Fault mutates with a fixed token table (`src/mutation/operators.ts`): comparisons, logic, arithmetic, booleans, `??`, rounding. LLM mutants would cover omitted or wrong calls.
- Keep scores honest: `equivalent-in-domain` already requires a declared complete domain. An LLM's "equivalent" must never remove a mutant from the denominator.
- Cheap syntactic filters come before any model.

## 8. Implementation
Accept an external, **frozen** mutant file (`{file, fileSha256, start, end, replacement, origin}`) generated outside Fault. Fault validates that each replacement parses, strips comment-only and token-identical edits, runs them like built-in candidates and reports them as a separate group with their own score. No model call inside the verifier; replay stays deterministic because the file is data.

## 9. Experimental validation
On the corpus of [FR-015](FR-015-js-ts-validation-corpus.md): same suite and same execution budget, built-in operators vs. built-in plus external mutants. Count real historical faults whose absence each set would have flagged, equivalents found by human review, and minutes spent. Generate mutants only from pre-fix code.

## 10. Ouput article?
**No** for LLM mutation itself (well covered). A short technical note on the frozen-mutant interface if it is built.
