# FB-001 benchmark suite

Methodology and results: [FB-001](../../docs/research/benchmarks/FB-001.md).

## What is frozen

Each `corpus/<id>/frozen.json` holds the English specification, the visible examples and the
held-out examples. `corpus/<id>/properties.mjs` holds fast-check properties written from the
same specification. `FROZEN.sha256` is the digest of those files. They were committed before
any reference, faulty or control implementation was written, and the runner refuses to start
if the digest differs.

## Derivation rules

Held-out examples come from the specification text only:

1. Each numeric threshold: the value below it, the value itself and, where distinct, the value above.
2. Each enumerated branch or transition at least once.
3. Each invalid-input class the specification names, once.
4. Interior values where a clause states a formula (rounding, sorting, capping).
5. Interactions the specification states explicitly (for example, a surcharge at a waiver threshold).

Visible examples are what a developer brief would typically show: mostly typical values and a
few obvious edge or error cases. The visible suite is exactly those examples as `node:test`
assertions. No input repeats between the visible and held-out sets.

Properties express the same clauses. Generators draw from the specified domain and mix in the
thresholds the specification names, with their neighbors.

## Split

`development` modules (shipping-fee, trial-window, split-bill, apply-coupon) may be used to
debug the harness or to study Fault. `evaluation` modules (the other eight) must never be used
to tune Fault, its operators, its defaults or this harness's scoring. Once a change to the tool
has been informed by an evaluation module, move that module to development and add a new one.
