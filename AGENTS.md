# Working on ouput fault_

Read [progress](docs/progress.md) and the focused guide for your change. Preserve the MIT attribution, v1 report schemas, MC run IDs, config, legacy command alias and JSON exit codes. Keep changes on the Ouput fork.

- Install with `npm ci --ignore-scripts`. Build before testing CLI or worker changes. Run `npm run verify`, `npm run test:package` and `npm run demo` for integration changes.
- Keep review and implementation roles separate. Never add real holdouts, secrets, private evidence, source excerpts or raw reports to fixtures, logs or commits. Run only trusted projects locally. Use synthetic data for tests.
- Keep ranking separate from correctness. Freeze replay inputs. Preserve adverse measurements, controls and skipped cases.
- Review [security](SECURITY.md) before changing runner permissions. Do not publish a release without approval.
