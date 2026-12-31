# Open leads

| Lead | Next step | Source |
| --- | --- | --- |
| Original tests against new code | Prototype with four fixtures: weakened assertion, renamed test, intended rule change, lockfile change | [FR-113](../competitors/FR-113-base-test-replay.md) |
| Sealed holdouts in CI | Recipe with an external encryption tool and a security review | [FR-116](../competitors/FR-116-sealed-ci-holdouts.md) |
| Holdout quality | Count how many plausible wrong versions each example rejects | [FR-111](../competitors/FR-111-evalplus.md) |
| Audit precision | Run on public commit history and label a sample by hand | [FE-001](../experiments/FE-001-audit-weakening.md) |
| Same weakening edits across several gates | Contact the authors first and publish every miss, including Fault's | [FR-112](../competitors/FR-112-test-integrity-gates.md) |
| Verdict-only feedback and an exposure count | `--feedback minimal`, with the count in the private record | [FR-001](../literature/FR-001-holdout-query-budget.md) |
| Holdouts that are too strict | `--accept REF` runs other correct versions through the same holdout | [FR-007](../literature/FR-007-variant-guided-strengthening.md) |
| Control outside the repository | `--control-dir`, reusing the snapshot reader | [FR-014](../literature/FR-014-leakage-and-benchmark-validity.md) |
| Held-out call sequences | Version 2 holdout schema | [FR-003](../literature/FR-003-specbench-compositional-holdouts.md) |
