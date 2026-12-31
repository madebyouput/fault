# FR-112 · Test-integrity gates for coding agents (2026 wave)

- **Relationship:** overlapping with `fault audit`, and **ahead of it**. Complementary to `evaluate`.
- **Read on:** 2026-12-31. Versions are npm or repository state on that date.

## Sources

| Tool | Analyzed | What its own docs say |
| --- | --- | --- |
| [redhand](https://github.com/crocs/redhand) | 1.3.1 | Diff check plus Stop hooks for Claude Code, Codex, Cursor, Antigravity; does not run the project |
| [goodhart](https://github.com/diassique/goodhart) | 0.4.0 | Weakened tests, type, lint, coverage, CI and hook settings in Python, JS/TS, Go; hooks and Action; never runs code |
| [proctor](https://github.com/catfish-1234/proctor) | 2.2.1 | Deleted tests, weakened assertions, hardcoded answers; hooks; optional dynamic checks |
| [falsum](https://github.com/falsum-dev/falsum) | 0.1.3 | Static AST and config gate plus base-test replay (FR-113) |
| [tamperward](https://github.com/hamsasoftware/tamperward) | 2.52.11 | Hook-time blocking, protected files, pristine verification (FR-113) |
| [overlock](https://github.com/rxova/overlock) | 0.10.4 | Skipped tests, loosened assertions, lowered coverage thresholds; agent Stop hook |
| [checkwash](https://github.com/taipei49314/checkwash) | 0.14.0 | Diff patterns for weakened tests and CI checks; no code execution (Python) |
| [testtrust](https://github.com/ravichauhan/testtrust) | repo | Python AST detection of weakened tests and CI/coverage regressions |
| [agent-roast](https://github.com/Nari-Ab/agent-roast) | repo | Hook, Git hook and PR check; deterministic and offline |
| [Aperture](https://github.com/Hankaws/aperture) | repo | PR checks including weakened tests, plus an editor |

Also seen, not reviewed in depth: `dsh-protect-tests`, `sawbuck`, `aigile-proof audit` (FR-118), `qedseal`, `@agentreceipts/recy`, `@aivolution/isitdone`.

## What they solve

An agent turns CI green by weakening the check.

## Method

Compare two snapshots statically and block at the agent's Stop event, commit or PR.

## Evidence

Capabilities above are **README claims**, not tested here. Adoption appears early: most repositories had few or no stars, and several were created in December 2026.

**Local probe of Fault (verified, 2026-12-31, build `0.1.0-dev.0` at commit `753232a`).** A synthetic commit made six weakening edits:

1. `toBe(true)` / `toBe(false)` → `toBeDefined()`
2. `test.skipIf(true)(...)`
3. `xit(...)`
4. coverage threshold `lines: 90` → `10` in `vitest.config.js`
5. `package.json` test script → `exit 0`
6. source rewritten to `if (h === 17) return true; if (h === 19) return false;`

`fault audit --base HEAD~1 --json` returned `"findings": []`, `scanned: 2`, exit 0. A positive control (`it.skip` replacing both tests) did report `restricted-tests` and `fewer-assertions`, so the command was working.

Reading `src/audit.ts` explains it: restricted tests match only `it|describe|test` `.skip|only|todo`; assertion strength is not compared; config and manifest files are not inspected; `literal-answer-branch` fires only when the comparison's parent is a conditional expression, return or arrow, not an `if` statement.

Reproduce: in an empty Git repository commit `export const accept = (h) => h <= 18;` with two `expect(...).toBe(...)` tests and the two config files, commit the six edits, run the command.

## Limitations

Static gates have false positives (legitimate refactors) and are bypassable by patterns they do not know. None proves behavior.

## What Fault can learn

This is Fault's **largest verified gap**. A clean `fault audit` today must not be read as "tests not weakened".

## Concrete implementation

In priority order, each with a fixture from the probe:

1. `skipIf`, `runIf`, `xit`, `xtest`, `xdescribe`, `fit`, `fdescribe`, and option-object `{ skip: true }` for `node:test`.
2. Matcher strength ranking: `toBe`/`toEqual`/`toStrictEqual` → `toBeDefined`/`toBeTruthy`/`toContain` = `weakened-assertion`.
3. `if` statements comparing a parameter with a literal that appears in a test argument.
4. Config and manifest diff: coverage thresholds, test include/exclude, `scripts.test`, `missedcase.json` itself.
5. State the covered patterns in the output (`rulesChecked`), and document what is not covered.

Alternative worth deciding explicitly: **do not build a full gate**. Say "use a dedicated integrity gate alongside Fault" and keep `audit` small.

## How to validate

The six probe edits plus a set of benign refactors in `tests/`; report detections and false positives together. Compare against two or three gates on the same fixtures, in an isolated runner, pinned versions.

## Article-worthiness

**High, if done evenly:** run the same six synthetic edits through several gates and Fault, publish every miss including Fault's. Contact authors first. Do not publish a ranking from this single probe.
