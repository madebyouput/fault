# FR-106 · QuickCheck

- **Relationship:** different layer (Haskell). Origin of the property-testing method Fault uses through fast-check.
- **Version analyzed:** 2.19.0.0 (Hackage, uploaded 2026-09-16).
- **Read on:** 2026-12-31. GitHub API: 794 stars, pushed 2026-09-16.

## Sources

- [Hackage](https://hackage.haskell.org/package/QuickCheck) · [Test.QuickCheck docs](https://hackage.haskell.org/package/QuickCheck-2.19.0.0/docs/Test-QuickCheck.html) · [Repository](https://github.com/nick8325/quickcheck)

## What it solves

Checks user-stated properties on random inputs and shrinks counterexamples.

## Method

`Args` carries `replay`, `maxSuccess`, `maxDiscardRatio`, `maxSize`, `maxShrinks`; `Result` reports test and discard counts.

## Evidence

API docs read.

## Limitations

Haskell only. Same oracle problem as any property tool.

## What Fault can learn

Discards are first-class. A property that accepted few inputs is weak evidence. Fault already reports discards and `unevaluated` for zero accepted inputs; it could also warn on a high discard ratio short of zero.

## Concrete implementation

Add `discardRatio` to property results and a documented advisory threshold. Advisory only: no change to exit codes or the v1 report schema unless added as an optional field that passes schema validation.

## How to validate

A fixture whose precondition rejects almost all vectors must warn; verdict and exit code unchanged.

## Article-worthiness

**None** alone.
