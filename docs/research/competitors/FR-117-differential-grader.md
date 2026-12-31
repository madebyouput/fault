# FR-117 · brevity1swos/holdout: differential held-out grader

- **Relationship:** overlapping with `fault evaluate`, language-agnostic at the process level.
- **Version analyzed:** 0.1.0 (README; crates.io per README; repository pushed 2026-12-13).
- **Read on:** 2026-12-31. 0 stars, MIT.

## Sources

- [Repository](https://github.com/brevity1swos/holdout)

## What it solves

A refactor or agent edit passes visible examples but changes behavior.

## Method

`record` a reference's outputs, `seal`, `grade` a candidate; `verify` with a live generator; `properties` for greenfield. JSON and exit codes; answers can be stored as hashes; procedure gating on trace strings.

## Evidence (author-reported, not reproduced)

README reports 28/29 on a QuixBugs gate and one SWE-bench Verified instance (`django__django-16485`) flagged although the official oracle marked it resolved. The author calls that one confirmed false green, not a rate, and says the tool adds little on tasks an agent already solves in one shot.

## Limitations

Unix-only candidate execution. Guarantees depend on keeping the seal out of band. Procedure gating is string matching.

## What Fault can learn

- "Visible minus held-out gap" is a clear headline number.
- Hashed expected values reduce what leaks if the oracle file is read.
- Generated inputs against a live reference mean there is nothing stored to steal.
- Its threat-model section states conditions plainly; match that.

## Concrete implementation

1. `evaluate --control REF --generate N`: inputs generated at grade time within a declared domain, the control as oracle, evaluator-held seed.
2. Optional hashed `expected` in hidden files (opaque failure, no value echo).

## How to validate

A candidate that memorises every static hidden input must still fail under generation. Replay with the recorded seed reproduces the verdict. Nondeterministic targets end inconclusive.

## Article-worthiness

**Low-medium.**
