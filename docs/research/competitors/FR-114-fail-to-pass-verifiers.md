# FR-114 · Fail-to-pass verifiers (TestDelta, PatchProof, mutaprobe prove-red)

- **Relationship:** overlapping with `fault verify --diff --base`.
- **Version analyzed:** TestDelta 0.1.1; PatchProof (repository pushed 2026-12-30, Show HN 2026-12-25); mutaprobe (repository pushed 2026-12-24).
- **Read on:** 2026-12-31. Stars: 0, 3, 3.

## Sources

- [TestDelta](https://github.com/mertdotdev/testdelta) · [PatchProof](https://github.com/JayadityaVetsa/PatchProof) · [mutaprobe](https://github.com/atul48kumar90/mutaprobe)
- [`docs/comparison.md`](../../comparison.md) · [`benchmarks/comparators/`](../../../benchmarks/comparators/README.md)

## What it solves

Would the new test have failed before the fix?

## Method

Apply changed tests to the base, run both sides, compare. PatchProof covers pytest, Jest and Vitest, locally and as a GitHub Action, and shows the failing assertion and both clean suites. TestDelta runs a configured command and records exit codes.

## Evidence

README claims for PatchProof and mutaprobe. For TestDelta, Fault's comparator harness notes that a throw inside the target can yield `PROVEN` while the observed assertion stays inconclusive (`benchmarks/comparators/README.md`).

## Limitations

Exit-code verdicts confuse import errors with assertion failures. A fail-to-pass test still says nothing about neighbouring inputs.

## What Fault can learn

PatchProof's pitch is one command with no configuration. Fault needs `init`, a config, cases and a control before the same question is answered. That setup cost is a real weakness.

## Concrete implementation

`fault verify --changed-tests --base REF`: discover added or changed test titles, run them on both revisions, classify using the existing assertion-identity reporters. No config file required for `node:test` and Vitest.

## How to validate

Extend the comparator harness with PatchProof on the same frozen rows: assertion failure, import failure, throw, flaky, passing on both. Record every disagreement, including ones where Fault is wrong.

## Article-worthiness

**Low-medium.** A crowded idea. Only the "PROVEN by a crash" distinction is worth illustrating.
