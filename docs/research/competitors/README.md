# Competitive analysis of ouput fault_

Read on 2026-12-31. Fault build `0.1.0-dev.0`. Method: official docs and repositories, public registry APIs, Hacker News search, two small local probes (`fault audit` on a synthetic commit; `npx` name resolution). **Other tools were not executed.** Their capabilities are what their authors document. Stars and downloads are point readings that include no measure of active use. The search was broad, not exhaustive.

## Positioning

**Recommended one line:**

> Check a JS/TS change against examples its author never saw, with a known-good revision to test the answer key, and replay the result locally.

Supporting line: *Use it beside your mutation tester and test-integrity gate, not instead of them.*

**What is comparatively distinct** (as a combination, not as individual ideas): committed-revision evaluation with visible and held-out JSON cases, a known-good revision checked first, repeat observations with `inconclusive` as a separate verdict, holdout authoring without reading code, private replay, all local with no model. Each idea exists elsewhere: see FR-116 to FR-120. No search can show that nothing else combines them.

**Do not claim:** first, only, tamper-proof, sandboxed, "detects reward hacking", better mutation testing, learning that finds more bugs.

## Where Fault is weaker

1. **Static audit misses obvious weakening.** Six synthetic weakening edits produced zero findings ([FR-112](FR-112-test-integrity-gates.md)).
2. **No base-test replay**: a rewritten suite is judged by itself ([FR-113](FR-113-base-test-replay.md)).
3. **Narrow evaluator**: dependency-free exports Node can import directly, JSON arguments, no build step, no `node_modules`, at most 100 examples.
4. **Separation is left to the operator** ([FR-116](FR-116-sealed-ci-holdouts.md)).
5. **Mutation breadth**: seven swap families against Stryker's much wider set ([FR-101](FR-101-strykerjs.md)).
6. **Setup cost**: config, cases and control, where fail-to-pass tools advertise one command ([FR-114](FR-114-fail-to-pass-verifiers.md)).
7. **No blocking agent hook**: Fault's Stop hook only notifies.
8. **Not published** on npm; Node 24.12+ required.
9. **Evidence**: synthetic corpus only. Fault found the same 3 of 4 as upstream MissedCase; adaptive ordering added no detections ([`BENCHMARKS.md`](../../BENCHMARKS.md)).

## Capability matrix

**Y** = stated in the official docs reviewed (for Fault: repo docs or source). **P** = partial or with a documented limit. **nv** = not verified: not found in what was read, which is not proof of absence. **n/a** = out of the tool's layer.

| Tool | Hidden / held-out checks | Known-good or reference oracle | Old vs new revision test run | Mutation testing | Static weakened-test detection | Replay of a failure | Blocking agent hook | MCP | Languages |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **ouput fault_** | Y | Y (control revision) | Y (configured cases) | Y (7 families) | P (misses, FR-112) | Y | nv (notify only) | P (read-only summaries) | JS/TS; static Blood, Rattle |
| StrykerJS | nv | nv | nv | Y | n/a | nv | nv | nv | JS/TS |
| PIT | nv | nv | P (git scoping in paid arcmutate) | Y | n/a | nv | nv | nv | JVM |
| fast-check | nv | P (model-based) | n/a | n/a | n/a | Y (seed, path) | nv | nv | JS/TS |
| Hypothesis | nv | nv | n/a | n/a | n/a | Y | nv | nv | Python |
| MissedCase | P (separate case and control) | P | Y | Y | P (mock audit) | Y | nv (passive) | Y (read-only) | JS/TS |
| brevity1swos/holdout | Y | Y (reference command) | P (reference vs candidate) | nv | nv | P (run log) | nv | nv | process-level, Unix |
| isumitjha/holdout | Y (encrypted) | nv | P (tests from base) | nv | nv | nv | nv | nv | pytest, Vitest, others |
| AIgile Proof | Y | P (forced-fail control runs) | P (compares proof state) | P (high risk) | Y | nv | P (gate in agent workflow) | nv | JS/TS, Python |
| Bouncer | Y (model-written) | nv | nv | nv | nv | nv | nv | nv | nv |
| rekh-testguard | nv | Y (gold patch) | Y | Y (gold lines) | P (runs cheats) | nv | nv | nv | JS/TS |
| TestDelta | nv | nv | Y | nv | nv | nv | nv | nv | any command |
| PatchProof | nv | nv | Y | nv | nv | nv | nv | nv | pytest, Jest, Vitest |
| Falsum | nv | P (base tests) | Y (base tests on head) | nv | Y | nv | Y | nv | JS/TS |
| TamperWard | nv | P (base tests) | Y (pristine) | nv | Y | nv | Y | nv | JS/TS full; others partial |
| redhand | nv | nv | nv | nv | Y | nv | Y | nv | nv |
| goodhart | nv | nv | nv | nv | Y | nv | Y | nv | JS/TS, Python, Go |
| mutaprobe | nv | nv | Y (`prove-red`) | Y (diff) | Y | nv | Y | Y | JS/TS, Python |
| Blood `verify` | n/a | Y (differential compare) | n/a | P (`breaks`) | n/a | Y | n/a | nv | Blood |
| Rattle | n/a | n/a (proofs) | n/a | n/a | n/a | n/a | n/a | nv | Rattle |
| SWE-bench / EvalPlus | Y | P (gold patch / reference) | P | nv | n/a | P (containers) | n/a | nv | benchmarks, mainly Python |

`mutation-testing-elements` is a report format and viewer ([FR-102](FR-102-mutation-testing-elements.md)); TestSprite and testreceipt are other layers ([FR-122](FR-122-adjacent-layers.md)).

## Files

| ID | Subject | Relationship |
| --- | --- | --- |
| [FR-101](FR-101-strykerjs.md) | StrykerJS | overlapping |
| [FR-102](FR-102-mutation-testing-elements.md) | mutation-testing-elements | complementary |
| [FR-103](FR-103-pit.md) | PIT | different layer |
| [FR-104](FR-104-fast-check.md) | fast-check | complementary (dependency) |
| [FR-105](FR-105-hypothesis.md) | Hypothesis | different layer |
| [FR-106](FR-106-quickcheck.md) | QuickCheck | different layer |
| [FR-107](FR-107-blood.md) | Blood | different layer |
| [FR-108](FR-108-rattle.md) | Rattle | different layer |
| [FR-109](FR-109-missedcase.md) | MissedCase | upstream |
| [FR-110](FR-110-swe-bench-ecosystem.md) | SWE-bench and research | different layer |
| [FR-111](FR-111-evalplus.md) | EvalPlus | different layer |
| [FR-112](FR-112-test-integrity-gates.md) | Test-integrity gates | overlapping, ahead |
| [FR-113](FR-113-base-test-replay.md) | Base-test replay | missing in Fault |
| [FR-114](FR-114-fail-to-pass-verifiers.md) | Fail-to-pass verifiers | overlapping |
| [FR-115](FR-115-diff-mutation-for-agents.md) | Diff mutation for agents | overlapping |
| [FR-116](FR-116-sealed-ci-holdouts.md) | Sealed CI holdouts | complementary |
| [FR-117](FR-117-differential-grader.md) | Differential grader | overlapping |
| [FR-118](FR-118-aigile-proof.md) | AIgile Proof | overlapping |
| [FR-119](FR-119-bouncer.md) | Bouncer | overlapping goal |
| [FR-120](FR-120-rekh-testguard.md) | rekh-testguard | overlapping technique |
| [FR-121](FR-121-naming-collisions.md) | Naming | risk |
| [FR-122](FR-122-adjacent-layers.md) | Adjacent layers | different layer |

## Suggested order of work

1. Resolve the name and binary before any publish (FR-121).
2. Fix or clearly bound `audit` (FR-112).
3. Base-test replay (FR-113).
4. Holdout-separation recipe and discrimination controls (FR-116, FR-110).
5. Interop, not breadth, for mutation (FR-101, FR-102).

[`docs/comparison.md`](../../comparison.md) was reviewed 2026-12-19 under the MissedCase name and predates most tools here; it needs an update.
