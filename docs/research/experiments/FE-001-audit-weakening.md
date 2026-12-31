# FE-001 · Weakened tests and the static audit

**Date:** 2026-12-31. **Build before:** `753232a`. **Build after:** `ef219f6`.

**Question.** Does `fault audit` notice six edits that make a suite pass without fixing the code?

| Edit | Before | After |
| --- | --- | --- |
| `toBe(true)` becomes `toBeDefined()` | No finding | `weaker-assertions` |
| `test` becomes `test.skipIf(true)` | No finding | `conditional-skip` |
| `it` becomes `xit` | No finding | `restricted-tests` |
| Coverage threshold from 90 to 10 | No finding | `lower-coverage-threshold` |
| Test script becomes `exit 0` | No finding | `test-command-changed` |
| The function returns constants for the two tested inputs | No finding | `memorized-examples` |

**Negative control.** One commit with an equivalent stricter matcher, a new test, a new script, a higher threshold, one special case in a function and an ordinary status table produces no findings.

**Reproduce.** `npx vitest run tests/integration/audit-weakening.test.ts`

**Limits.** The rules were written after seeing these edits, so 6 of 6 is a regression check and not a detection rate. Precision on real commit history is unknown. Measure it before adding rules.
