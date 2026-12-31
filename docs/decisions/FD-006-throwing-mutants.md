# FD-006 · Mutations that make a test throw

**Date:** 2026-12-31. **Status:** accepted.

**Context.** Fault only counted assertion failures as detections. A mutation such as `=== 0` to `!== 0` can make the code read a missing element, and the test stops with a `TypeError`. That result was inconclusive, so one such mutation left a correct change as incomplete with exit code 2. The [FB-001 benchmark](../research/benchmarks/FB-001.md) exposed it.

**Decision.** Count the variant as detected when the baseline passed, every test was discovered and ran again, and a test threw on every repeat. A failed import, a changed set of tests or mixed outcomes stay inconclusive.

**Why not every error.** A module that does not load says little about the tests. It can also come from the environment.

**Consequences.** Mutation scores can rise on the same code. Report schemas do not change. The benchmark keeps the results of the build it measured, from before this change.
