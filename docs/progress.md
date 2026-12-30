# Engineering log

## 1 · Upstream audit and stabilization

Base `DevModee/missedcase@a79cdb9` (MIT). On Windows, Node 26.7.0, npm 11.19.0, the unchanged `npm run verify` passed lint, type checking, build and 161 tests in 31 files. Five optional tests were skipped. See the [source review](upstream-audit.md).

The initial independent evaluator prototype passed seven CLI scenarios. The renamed build ran the [coupon demonstration](../examples/fault.mjs) successfully. Its two incorrect implementations passed the visible checks, its reference caught the invalid answer key and its public replay matched. The package uses a development version. No release was published.
A staged build passed lint, 11 evaluator and isolation tests, and the archive install test with both commands. The logo uses the Ouput and Pulse paths with one displaced pixel. See the [brand guide](BRAND.md).

## 2 · Evidence and learning

Added opt-in prioritization and local dispositions on top of regression cards, DNA and the existing incremental cache. A staged build passed six tests covering learning, review history, replay and cache eligibility. [Memory](MEMORY.md) records the scope and invalidation rules.

## 3 - Blind verification and replay

Added matrix-based reviewer generation without source access, private replay, public explanation and comparison, static review signals and stricter suite invalidation. All 18 tests across four focused suites passed, including a changed HEAD and a tampered private record. See [verification](VERIFICATION.md).
