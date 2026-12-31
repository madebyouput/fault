# FR-103 · PIT (pitest) and arcmutate

- **Relationship:** different layer (JVM). A design reference.
- **Version analyzed:** PIT 1.31.1 (2026-12-21, Maven Central and GitHub releases).
- **Read on:** 2026-12-31. GitHub API: 1,912 stars, pushed 2026-12-30, Apache-2.0.

## Sources

- [pitest.org](https://pitest.org/) · [Repository](https://github.com/hcoles/pitest)
- [Incremental analysis](https://pitest.org/quickstart/incremental_analysis/)
- [arcmutate git integration](https://docs.arcmutate.com/docs/git-integration.html) (commercial add-on from the same team)

## What it solves

Mutation testing for Java and the JVM.

## Method

Bytecode mutation. Experimental incremental analysis stores history (`historyInputLocation`/`historyOutputLocation`, or `withHistory`) and infers results for unchanged class and test pairs. arcmutate adds git-based scoping for pull requests.

## Evidence

The incremental page lists which inferences can be wrong: all except re-prioritising the last killing test introduce potential error, because only superclass and outer-class dependencies are considered. The authors call the underlying assumption "currently unproven".

## Limitations

JVM only. Incremental results are approximate by the authors' own statement. Git-aware PR analysis is in the paid add-on.

## What Fault can learn

- State the soundness of each cache rule in one place, including what is assumed. PIT's page is a good model.
- "Run the last killing test first" is a safe optimisation: it changes order, never verdicts. It matches Fault's rule that ranking is separate from correctness.

## Concrete implementation

Add a "Reuse rules and their assumptions" table to `docs/MEMORY.md`: rule, what it trusts, a counterexample that would break it, and the test that covers it. Consider storing the failing test identity per detected mutant and running it first, with the full baseline still required.

## How to validate

For each row, a fixture that violates the assumption and asserts Fault reruns. For ordering, compare verdict sets with and without it: they must be identical.

## Article-worthiness

**Low** alone. Could support a longer piece on the soundness of mutation caches (with FR-101).
