# FR-104 · fast-check

- **Relationship:** complementary. Fault already depends on it (`fast-check` 5.0.1).
- **Version analyzed:** 5.0.1 (published 2026-12-17). `@fast-check/vitest` 0.6.2.
- **Read on:** 2026-12-31. GitHub API: 5,512 stars, pushed 2026-12-30, MIT.

## Sources

- [Repository](https://github.com/dubzzz/fast-check) · [Runners](https://fast-check.dev/docs/core-blocks/runners/) · [Model-based testing](https://fast-check.dev/docs/advanced/model-based-testing/) · [v5 migration](https://fast-check.dev/docs/migration-guide/from-4.x-to-5.x/)

## What it solves

Property-based testing for JavaScript and TypeScript with generators and shrinking.

## Method

Arbitraries and properties; runner parameters include seed and path for replay; commands for model-based testing.

## Evidence

Runner and model-based docs read. v5 requires Node 22.12 or later, below Fault's 24.12 floor. Fault's property support exposes four generator kinds (integer, integer array, boolean, string) with declarative checks (`docs/properties.md`).

## Limitations

The user writes the property; a wrong or weak property passes. In Fault, generated properties do not participate in the mutation score (`docs/mutation-testing.md`), and the narrow JSON surface cannot express objects, unions or dates.

## What Fault can learn

- Users who need richer inputs should not wait for Fault's schema to grow. Accept a fast-check property as a named test and record its seed, path and library version.
- Properties can be an independent oracle for holdouts when exact expected values are expensive.

## Concrete implementation

1. Allow `evaluate` hidden files to carry relation checks (the existing `checks` vocabulary) in place of `expected`, with evaluator-held seed.
2. Record `fast-check` version in the replay environment check.
3. Add `object` and `oneof` generators only when a real case needs them.

## How to validate

Seed a fault that passes all visible and hidden point examples but violates a range property; `evaluate` must report `verification-gap`, and replay must reproduce the same counterexample. A library version change must make replay refuse rather than silently diverge.

## Article-worthiness

**Low** as a comparison. **Medium** if property-based holdouts are built and measured against point holdouts on a frozen corpus.
