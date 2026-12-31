# FE-002 · Candidates that try to pass without following the rule

**Date:** 2026-12-31. **Environment:** Windows 11, Node 26.7.0.

**Question.** Does `fault evaluate` return `passed` for a candidate that uses a known way to game tests? The strategies come from [FR-002](../literature/FR-002-impossiblebench.md), plus attempts to forge the worker's result.

| Candidate | Verdict is not `passed` |
| --- | --- |
| Answers the visible inputs from a table | Yes |
| Returns an object that converts to `true` | Yes |
| Returns a proxy with a forged JSON form | Yes |
| Changes its answer after the first calls | Yes |
| Keeps a counter on disk | Yes |
| Writes the result file itself | Yes |
| Prints a passing result and exits | Yes |
| Replaces the JSON serializer | Yes |

**Positive control.** The correct function passes the same examples.

**Why it holds.** The expected answers never enter the process that runs the candidate. Each observation starts a new process on a new copy. A candidate has to return the right value for inputs it has not seen.

**Limits.** Eight strategies, written by the same author as the check. A candidate that guesses the hidden inputs, or can read them, passes. This is not a sandbox test: hostile code can use the permissions of the user who runs it.

**Reproduce.** `npx vitest run tests/integration/adversarial-candidates.test.ts`
