# FR-108 · Rattle

- **Relationship:** different layer (verified language and proof checker). Fault only flags weakened contracts or proof settings statically.
- **Version analyzed:** commit `3237c149` (2026-12-17), still the latest commit seen on 2026-12-31. No versioned release was checked.
- **Read on:** 2026-12-31. GitHub API: 34,605 stars, Apache-2.0.

## Sources

- [Repository](https://github.com/anthropics/rattle) · [Guide](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/docs/GUIDE.md) · [Threat model](https://github.com/anthropics/rattle/blob/HEAD/rattle/docs/THREAT_MODEL.md)

## What it solves

End-to-end verification of programs with `requires`/`ensures` contracts down to x86 executables.

## Method

Contracts in AnTT become proof obligations over MIR; verified backends.

## Evidence

README read. It says "research preview, not maintained and not accepting contributions", lists known holes in AnTT and Rattle, and says no guarantees apply to programs built without proofs.

## Limitations

x86-64 Linux only. An unmaintained preview has a small user base. Fault's audit counts annotations per path; equal-count replacement of a strong postcondition with a weak one is invisible (documented).

## What Fault can learn

The durable lesson: with proofs, the attack surface moves to the **specification**. Weakening `ensures` or setting `proved = False` is the proof-world version of weakening an assertion. That framing applies to every agent verification loop.

## Concrete implementation

Low investment. Upgrade `rattle-fewer-ensures` to also report changed `ensures`/`requires` blocks (path and line only, no contract text) for human review.

## How to validate

Fixture: replace `ensures { result == a + b }` with a trivially true clause, same count. Current audit should stay silent (record that); the new signal should fire. A whitespace-only edit must not fire.

## Article-worthiness

**Medium** as part of "who checks the specification?". Low as a standalone product claim, given Rattle's preview status.
