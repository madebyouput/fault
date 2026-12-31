# Reproducibility notes

- Agent shells can define `NoDefaultCurrentDirectoryInExePath`. It hides the Windows lookup of executables in the current directory. Delete it in any test that covers that lookup.
- A simulated pnpm layout did not reproduce a failure that a real pnpm 12.31 install showed: under Node's permission model the worker also needs read access to the links beside its own package, not only to their targets. `npm install --install-strategy=linked` reproduces it without pnpm.
- `node --test` reads file arguments as glob patterns. Escape `[` as `[[]`.
- Run IDs depend on the environment, revision and tool version. Compare verdicts across machines, and IDs only on the same setup.
