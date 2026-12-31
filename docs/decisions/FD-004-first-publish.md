# FD-004 · First npm publish

**Date:** 2026-12-31. **Status:** proposed.

**Context.** npm Trusted Publishing needs a package that already exists. A publish from a laptop has no provenance. npm documents staging a new package from CI with a stage-only token, but the full combination has not been tried here.

**Decision.** Stage 0.1.0 from GitHub Actions with provenance and a short-lived stage-only token. A maintainer approves it with 2FA. Delete the token afterwards and configure Trusted Publishing just before the next release, since an unused configuration expires after two days.

**Fallback.** If staging fails, publish 0.1.0 by hand with 2FA and without provenance. Do not widen the token.
