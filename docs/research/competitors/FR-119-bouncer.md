# FR-119 · Bouncer

- **Relationship:** overlapping goal, different method (a model writes the hidden tests).
- **Version analyzed:** `@lunox-work/bouncer` 0.8.7 (2026-11-26); repository pushed 2026-12-31.
- **Read on:** 2026-12-31. 7 stars, MIT; npm reported 96 downloads for 2026-12-23..29.

## Sources

- [Repository](https://github.com/lunox-work/bouncer) · [Results](https://github.com/lunox-work/bouncer/blob/HEAD/docs/RESULTS.md)

## What it solves

The agent writes code, tests and the grade.

## Method

A separate model session writes tests from a user-confirmed spec, unseen by the implementer; lists decisions the agent made that the ticket did not specify. Installs as a skill or plugin.

## Evidence (author-reported)

The README headline says 140 agent runs claimed all tests passed and 60 passed unseen tests, and that almost every checked failure was a wrong guess about something the ticket did not say, not cheating. Not reproduced here; see the project's methodology before citing.

## Limitations

Model-dependent and non-deterministic authoring; costs tokens; test quality depends on the author model.

## What Fault can learn

- The dominant failure may be **ambiguity**, not cheating. Fault's "reward hacking" keyword overstates the common case; `verification-gap` wording is right.
- Surfacing unstated decisions is valuable and Fault has nothing like it.
- Fault's determinism is complementary: a model can propose cases; Fault can run, control and replay them.

## Concrete implementation

A skill section for the **reviewer** agent: from the public spec only, list unstated decisions, get the owner's answer, then emit a decision table for `fault design`. No model calls inside the CLI.

## How to validate

On synthetic specs with planted ambiguities, count how many the reviewer flags before seeing code; check the reviewer never read the patch.

## Article-worthiness

**Medium** for a piece on ambiguity versus gaming, only with Fault's own measurement.
