# FR-113 · Base-test replay / pristine verification (Falsum, TamperWard)

- **Relationship:** overlapping goal, **a technique Fault does not have**.
- **Version analyzed:** `falsum` 0.1.3; `tamperward` 2.52.11.
- **Read on:** 2026-12-31. Both GitHub repositories showed 0 stars.

## Sources

- [Falsum README](https://github.com/falsum-dev/falsum/blob/HEAD/README.md) · [falsum.dev](https://falsum.dev)
- [TamperWard README](https://github.com/hamsasoftware/tamperward/blob/HEAD/README.md)

## What it solves

A patch edits tests or runner config so that they agree with wrong code. No pattern list is needed if the **old** tests are run against the **new** code.

## Method

Falsum runs untouched merge-base tests, helpers and runner configs against head production code in an isolated worktree and reports `CONTRACT_DRIFT`. It reads its own policy from the merge base. TamperWard offers `verify --base main`, a pristine-suite re-execution.

## Evidence

README claims; not executed here. Falsum states its published 308-PR benchmark measured only static rules and **excluded** replay, so replay effectiveness is not measured there. Verified in Fault: the original suite runs on the head snapshot (`src/baseline.ts`, `observeSuite` uses `pair.head`), so a rewritten suite is judged by itself.

## Limitations

Intentional contract changes fail by design and need a human override. Needs unchanged lockfiles (Falsum) and executes project code.

## What Fault can learn

This is cheap for Fault, which already has Git snapshots, isolated copies, repeat stability and exit codes. It also closes probe edits 1-3 and 5 of FR-112 without new patterns, provided the base runner config and command are used.

## Concrete implementation

`fault verify --diff --base main --pristine-tests`:

1. Snapshot head; overlay base versions of files matching the suite globs, test helpers and runner config.
2. Run the baseline suite with repeats.
3. Report `contract-drift` separately, listing test identities. Intentional changes are accepted by a reviewer, never by a flag in the PR.
4. Added tests are ignored in this arm; lockfile changes make it inconclusive.
5. Additive field only; keep v1 report compatibility.

## How to validate

Fixtures: weakened assertion with a real bug (must report), renamed test with identical behavior (report as inconclusive or missing, not pass), intentional rule change (report drift), lockfile change (inconclusive). Count false alarms over benign historical commits.

## Article-worthiness

**Medium.** The idea is already public in at least two tools; write it as a measurement, not as a new idea.
