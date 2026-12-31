# Experiments

| ID | Question | Result |
| --- | --- | --- |
| [FE-001](FE-001-audit-weakening.md) | Does `audit` notice six common ways to weaken a test? | Before: 0 of 6. After the change: 6 of 6 on the same fixtures |
| [FE-002](FE-002-adversarial-candidates.md) | Does `evaluate` pass candidates that use known ways to game tests? | 0 of 8 passed. The correct function did |
| [FE-003](FE-003-workspace-links.md) | Which code do tests load when a copy shares `node_modules` in a workspace? | The main checkout's. A broken commit passed. Known problem, and Fault had it |
