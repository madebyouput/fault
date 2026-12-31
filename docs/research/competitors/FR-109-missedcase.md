# FR-109 · MissedCase (upstream)

- **Relationship:** overlapping almost entirely. Fault is a fork of it.
- **Version analyzed:** GitHub `package.json` 1.3.1 (the fork base is `a79cdb9`); npm latest is **1.3.0** (2026-12-21).
- **Read on:** 2026-12-31. GitHub API: 0 stars, pushed 2026-12-22, MIT.

## Sources

- [Repository](https://github.com/DevModee/missedcase) · [npm](https://registry.npmjs.org/missedcase) · [`docs/upstream-audit.md`](../../upstream-audit.md) · [`docs/BENCHMARKS.md`](../../BENCHMARKS.md)

## What it solves

Shows which tests catch a regression across two Git revisions and replays the evidence.

## Method

Same assertion on both revisions, diff-scoped mutations, properties, history-based hints, MCP, VS Code, skill and hook.

## Evidence

Upstream README read. From Fault's own frozen synthetic corpus: original suite found 1/4 regressions; MissedCase 1.3.1, Fault and Fault adaptive each found 3/4; none raised a false positive on 2 controls. **Fault detected nothing extra over upstream there**, and median wall time was 5,841 ms for Fault generic against 5,269 ms for MissedCase (one busy machine; not a speed ranking).

## Limitations

Fault's additions over upstream: independent `evaluate` with hidden cases and control, holdout generation, private replay, local learning and ordering, `audit` (including Blood and Rattle), `explain`/`compare`. None has field evidence of added detection.

## What Fault can learn

- Say precisely what the fork adds, or readers will assume it is a rename.
- Upstream is installable from npm; Fault is **not** (`@madebyouput/fault` returned 404 on the registry on 2026-12-31).

## Concrete implementation

A short "Fault vs MissedCase" table in the README listing only the additions above, linking the benchmark. Keep MIT attribution. Offer generic fixes upstream.

## How to validate

Each row of the table maps to a CLI command that exists in one build and not the other. Re-run the four-arm benchmark after any engine change and publish ties and losses.

## Article-worthiness

**Low.** The ordering result (more known gaps first, no added detections, one fewer combined detection in the first two positions) is an honest negative result worth including in a methods piece.
