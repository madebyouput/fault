# FD-001 · Name and binaries

**Date:** 2026-12-31. **Status:** accepted.

**Context.** The bare npm name `fault` belongs to an unrelated error library with no binary. A Rust tool for developers also installs a `fault` command. See [FR-121](../research/competitors/FR-121-naming-collisions.md).

**Decision.** Keep the product name and the `fault` command. Add `ouput-fault` as an unambiguous binary and keep `missedcase`. Documentation leads with the scoped install and `npx @madebyouput/fault`, and warns about bare `npx fault`.

**Consequences.** A user who skips the install step gets an npm error today. If the unrelated package ever adds a binary, that user would run it. The README warning and the skill's rule against downloading by name reduce this risk but do not remove it.
