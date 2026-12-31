# FR-115 · Diff-scoped mutation tools aimed at agents

- **Relationship:** overlapping with `fault check --diff`.
- **Read on:** 2026-12-31. All young (repositories created or first seen November-December 2026, except Mewt, 2025-11).

## Sources

| Tool | Own description | Stars |
| --- | --- | --- |
| [mutaprobe](https://github.com/atul48kumar90/mutaprobe) | Diff-scoped mutation and test-theater audit, TS/JS and Python; MCP, Stop hooks, Action | 3 |
| [MutantGate](https://github.com/luckystore1/mutantgate) | Runs Stryker on PR-changed lines; CLI, Action, MCP | 0 |
| [mutdiff](https://github.com/AmerAlali/mutdiff) | Diff-only mutation across 12 languages | 3 |
| [DiffBite](https://github.com/z3377097916-web/diffbite) | Diff mutation with MCP and an evidence card | not read |
| [Mewt](https://github.com/trailofbits/mewt) ([post](https://blog.trailofbits.com/2026/04/01/mutation-testing-for-the-agentic-era/)) | Trail of Bits, agent-oriented mutation, several languages; AGPL-3.0; Windows unsupported | 67 |

## What they solve

Full mutation runs are too slow for an agent's edit loop.

## Method

Mutate only changed lines; hand survivors back to the agent.

## Evidence

README claims only. Speed and score figures published by these projects were not reproduced and are not repeated here.

## Limitations

Very new, single-maintainer in most cases, self-reported benchmarks. Feeding survivors to the implementing agent invites tests written to kill mutants and not to state requirements.

## What Fault can learn

- Diff-scoped mutation plus MCP is **not** a differentiator. Do not lead with it.
- Fault's MCP is read-only on saved summaries, while others can run checks. Read-only is a safety property; say it is a choice.
- Fault reports repeat stability and separates crashes from assertion failures; show that with a fixture rather than claim it.

## Concrete implementation

No new mutation features. Ensure `check --diff --profile quick` has a measured, published cold and warm time on a mid-size public repository, with skipped mutants reported.

## How to validate

Same commit, same ranges, matched mutant identities across Fault, Stryker and one of these, three repeats, report unmatched variants.

## Article-worthiness

**Low.**
