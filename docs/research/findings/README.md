# Findings

| Finding | Reproduction | Write-up |
| --- | --- | --- |
| A Blood proof that nobody reads leaves a test green with a clean lint | `node examples/blood/proof.mjs /path/to/blood` | [Refund experiment](../../VERIFICATION.md#refund-experiment) |
| Two inputs from one seed can leave half of the combinations unreachable | `node examples/blood/packing.mjs /path/to/blood` | [Packing experiment](../../VERIFICATION.md#packing-experiment) |
| Removing a Rattle postcondition lets a defective function pass | [Rattle workflow](../../ci.md#rattle-on-linux) | [Coupon experiment, in Spanish](../../articles/blood-rattle.md) |
| An installed permission-restricted worker fails under isolated `node_modules` unless it can read the package links | `npm run test:package` | [Reproducibility notes](../reproducibility/README.md) |

All use synthetic code. None is a vulnerability in the tool under study.
