# FD-002 · Node versions

**Date:** 2026-12-31. **Status:** accepted for 0.1.

**Context.** `--allow-inspector` sets the current minimum of 24.12.0. By analysis, Node 22.20 could work by passing that flag only where it exists. This was not executed. Node 22 reaches end of life on 2027-04-30.

**Decision.** Support 24.12.0 and later. CI runs the exact minimum on Linux, a later 24.x and 26.x.

**Consequences.** Projects on Node 22 cannot install 0.1. Reconsider only if early users ask for it.
