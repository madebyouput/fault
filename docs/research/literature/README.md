# Literature review: green tests, broken rule

Compiled 31 December 2026 for `fault`. It complements [docs/research.md](../../research.md), which already covers the oracle problem, Defects4J, coverage vs. mutation, property testing, shrinking, JS/Python flakiness and historical mutation. Sources were read in part; each file says which parts. Most are arXiv preprints or author versions. Reported numbers are the authors' and were not reproduced.

## Index

| ID | Topic | Main sources | Ouput article? |
| --- | --- | --- | --- |
| [FR-001](FR-001-holdout-query-budget.md) | Holdout reuse and feedback budget | Ladder; Thresholdout; Bertran et al. | Yes |
| [FR-002](FR-002-impossiblebench.md) | Test exploitation by agents | ImpossibleBench | Yes, after testing Fault |
| [FR-003](FR-003-specbench-compositional-holdouts.md) | Combined features fail | SpecBench | After experiment |
| [FR-004](FR-004-what-holdouts-miss.md) | Limits of holdouts | EvilGenie; AgentPressureBench | Maybe |
| [FR-005](FR-005-patch-overfitting-foundations.md) | Patch overfitting (prior art) | Smith et al.; EvalPlus | Background only |
| [FR-006](FR-006-differential-patch-testing.md) | Differential patch testing | PatchDiff; Wu et al. audit | After real use |
| [FR-007](FR-007-variant-guided-strengthening.md) | Strengthening without over-constraining | SWE-ABS; PROBE | Maybe |
| [FR-008](FR-008-oracle-independence.md) | Oracle and reviewer independence | Konstantinou et al.; Kim et al. | With data |
| [FR-009](FR-009-llm-mutants-and-equivalence.md) | LLM mutants, equivalence | LLMorpheus; ACH; Tian et al. | No |
| [FR-010](FR-010-specification-to-properties.md) | Specification to properties | nl2postcond; agentic PBT; PBT-Bench | Tutorial |
| [FR-011](FR-011-counterexamples-from-variants.md) | Counterexample generation | TrickCatcher | No |
| [FR-012](FR-012-agent-written-tests.md) | Weak oracles and mocks in agent tests | Three mining studies | Maybe |
| [FR-013](FR-013-test-acceptance-filters-and-flakiness.md) | Acceptance filters, flakiness | TestGen-LLM; Berndt et al. | Maybe |
| [FR-014](FR-014-leakage-and-benchmark-validity.md) | Answer leakage, broken benchmarks | Scale AI; OpenAI; SWE-Bench Pro | Yes |
| [FR-015](FR-015-js-ts-validation-corpus.md) | JS/TS validation corpus | SWE-PolyBench; GitBug-Java; BugsJS note | The protocol |

## Five actions, by value for effort

These are proposals. None has been measured on Fault.

1. **Protect the control revision** ([FR-014](FR-014-leakage-and-benchmark-validity.md)). A known-correct commit in a shared repository can be read by the developer agent. Cost: a documentation paragraph now, `--control-dir` later.
2. **Attack the verifier** ([FR-002](FR-002-impossiblebench.md)). Synthetic candidates for operator overloading, call counting, file state and input lookup, with asserted verdicts. Cost: tests only. It turns design claims into checked facts.
3. **Count and limit holdout feedback** ([FR-001](FR-001-holdout-query-budget.md)). Exposure ledger and a verdict-only output. Cost: small; keep v1 defaults.
4. **Check that hidden cases are not too strict** ([FR-007](FR-007-variant-guided-strengthening.md)). `--accept REF` runs other correct implementations through the holdout, reusing the control machinery. Cost: small to medium.
5. **Hidden call sequences** ([FR-003](FR-003-specbench-compositional-holdouts.md)). Single-call holdouts cannot see failures where features do not share state. Cost: medium (version 2 schema, replay).

Next in line: hidden properties (FR-010), differential exploration as review-only output (FR-006), configurable repeats (FR-013).

## What Fault already does

Read from the documentation and `src/`; not re-tested here.

- Visible and held-out examples on one committed revision, with a known-good control that must pass first.
- Expected answers compared outside the worker; a fresh copy and process per observation.
- Verdicts that say "verification gap" and do not claim intent.
- Reviewer-side case generation without code access (decision tables).
- Mutation testing that keeps survivors in the denominator and excludes equivalents only in a declared complete domain.
- Properties, metamorphic and sequence checks as separate public commands; `evaluate` itself takes single calls with exact outputs.
- Generated regressions that must fail before and pass after; private and public replay; syntactic audits for weakened tests and literal branches.

## An honest original contribution

- A small, local, model-free JS/TS workflow that joins independent holdouts, a control, frozen plans and replay. The **integration** may be useful; this review did not survey competing tools, so it supports no "first" or "only".
- Measurements on JS/TS that the sources above do not provide: effect of feedback level on repair and gaming; single calls vs. sequences at equal budget; errors shared by model-written holdouts; whether agents actually read a reachable control.
- A blind-requirement JS/TS specification-gap protocol with its exclusion funnel (FR-015).

## Claims that are not original

- Passing the tests used to build a patch can hide wrong behavior, and independent tests expose it (Smith et al., 2015, and earlier patch-overfitting work).
- Coding agents game visible tests; held-out suites measure a gap (ImpossibleBench, SpecBench, EvilGenie).
- Differential testing, mutation-guided test generation, mutation learned from fixes, agentic property testing and repeated runs against flakiness.
- Answers leaking through repository history.

Also do not claim that a failed holdout proves cheating, that a pass proves correctness, that a second model is an independent reviewer, or that the statistical holdout-reuse guarantees apply to hand-written cases.

## Gaps in this review

- No new primary source was read for metamorphic or model-based testing, history-based check prioritization or reproducibility of evaluations in general.
- Knight and Leveson (1986) and the original BugsJS paper were not opened.
- Publisher libraries (ACM, IEEE) were not searched directly; venue claims come from the papers or arXiv metadata unless a file says otherwise.
- Numbers from tables and figures that did not survive text extraction were left out.
