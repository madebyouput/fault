# FD-003 · Scope of the static audit

**Date:** 2026-12-31. **Status:** accepted.

**Context.** Six synthetic edits that weakened tests produced no findings ([FR-112](../research/competitors/FR-112-test-integrity-gates.md)). Several dedicated tools block such edits from agent hooks.

**Decision.** Detect those six patterns, compare with the base revision to avoid reporting old conditions, and keep findings advisory with exit code 0. Do not add a blocking hook. Running the original tests against new code is the stronger answer and is planned for 0.2.

**Evidence.** The six edits now produce findings, and a set of ordinary refactors produces none (`tests/integration/audit-weakening.test.ts`). The fixtures and the rules were written by the same author, so this does not measure precision on real projects.

**Consequences.** Unknown patterns still pass. The documentation says that a clean audit is not a guarantee.
