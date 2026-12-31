# FR-010 · From requirement text to executable properties

## 1. Sources
- M. Endres, S. Fakhoury, S. Chakraborty, S. K. Lahiri, "Can Large Language Models Transform Natural Language Intent into Formal Method Postconditions?", FSE 2024, https://arxiv.org/abs/2310.01831
- M. Maaz, L. DeVoe, Z. Hatfield-Dodds, N. Carlini, "Agentic Property-Based Testing: Finding Bugs Across the Python Ecosystem", https://arxiv.org/abs/2510.09907
- L. Jing, X. Wang, L. Zhang, S. S. Du, "PBT-Bench: Benchmarking AI Agents on Property-Based Testing", https://arxiv.org/abs/2605.15229

## 2. Version and read scope
Analyzed 2026-12-31. Endres v2 (15 Apr 2024): abstract, introduction, Defects4J method and results. Maaz v1 (10 Oct 2025), NeurIPS 2025 workshop paper: main text. PBT-Bench v4 (6 Oct 2026): abstract, introduction, limitations.

## 3. Problem
Examples check points. A requirement is usually a rule over many inputs.

## 4. Method
- Endres: LLM turns documentation into assertion postconditions; keep those that pass the fixed version and fail the buggy one.
- Maaz: a coding agent reads docs and code, proposes properties, writes Hypothesis tests, triages failures.
- PBT-Bench: 100 problems with 365 injected bugs in 40 Python libraries, designed so default random inputs rarely trigger them.

## 5. Evidence (as reported)
- Endres: postconditions discriminated 70 buggy methods from 64 Defects4J bugs, 12.2% of those considered.
- Maaz: 984 reports over 100 packages; on manual review 56% valid (95% CI 42–70%) and 32% worth reporting; among 21 top-ranked, 86% valid. Initial reviewer agreement was low (κ = 0.31). About $9.93 per valid bug.
- PBT-Bench: bug recall 42.1–83.4% across models with a property-testing prompt; the prompt's effect ranged from −8 to +42 points.

## 6. Limitations
Java and Python. Maaz derives properties partly **from code**, so it can assert current behavior ([FR-008](FR-008-oracle-independence.md)), and about half of all reports were not valid. PBT-Bench bugs are injected.

## 7. What Fault can learn
- `fault check` already runs declared properties with fast-check, but `fault evaluate` takes only exact input/output pairs. A holdout cannot say "the fee is never negative" or accept any of several valid outputs.
- Generator design is where bugs are missed, so report accepted and discarded inputs (already done in [properties](../../properties.md)).
- A property needs the same guards as a case: it must pass the known-good control.

## 8. Implementation
Let the version 2 holdout contain properties using the existing declarative check kinds (`range`, `permutation`, `idempotent`, …) and generators, with a fixed seed. Require `--control` when hidden properties are present. A violation reports only counts publicly; the shrunk input stays in the private record. No generated code is executed as an oracle. An agent may **propose** properties to the evaluator outside Fault.

## 9. Experimental validation
Same requirement, same execution budget: N hidden examples vs. M hidden properties on seeded bugs. Measure faults found, false alarms on two correct implementations, and authoring minutes. Sweep seeds and iteration counts; publish bugs only the examples found.

## 10. Ouput article?
**Yes, a tutorial** (in Spanish): one business rule as examples and as properties in JS/TS, with a case each misses. Not a novelty claim.
