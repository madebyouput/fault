# VS Code extension

The [extension](https://github.com/madebyouput/fault/blob/main/integrations/vscode/README.md) is a thin client of the CLI installed in the open folder. Its README covers commands and settings. This page records how it is built and checked.

## Design

| File | Role |
| --- | --- |
| `integrations/vscode/extension.cjs` | Commands, confirmations, Problems, quick picks and the output channel |
| `integrations/vscode/core.cjs` | CLI and Node resolution, process control, report parsing and stale-file checks. No editor API |
| `integrations/vscode/smoke.test.cjs` | Tests against reports produced by the built CLI on synthetic projects |

Both source files are plain CommonJS with no build step or runtime dependencies. Verdicts come from the CLI: the extension runs `doctor`, `init`, `check`, `report`, `explain`, `replay` and `demo`, and parses version 1 reports. It implements no verification of its own.

Findings use Problems for locations it can check against a file hash, and a quick pick for everything else. There is no tree view or webview.

## Boundaries

- **Trust.** The manifest disables the extension in untrusted and virtual workspaces, and each command checks trust again. Activation registers handlers and starts no process.
- **Consent.** Verification and replay show a modal confirmation naming the execution of project code. One such run, or the demo, can be active per window.
- **Executables.** The CLI must be `node_modules/@madebyouput/fault/dist/cli.js` in the folder, or `node_modules/missedcase/` when the scoped package is absent. Links made by the package manager are followed. Node comes from an absolute `PATH` entry whose real location is outside the folder, or from the machine-scoped `fault.nodePath`.
- **Windows.** The CLI starts `git` by name in the project folder. Windows would search that folder first, so the extension sets `NoDefaultCurrentDirectoryInExePath=1` for the CLI and its children. CLI 0.1.0 and later set it themselves. The extension keeps it for older local installs. The isolated test workers receive a reduced environment without the variable, and they already execute project code.
- **Paths from reports.** A file opens only if it is a regular file that resolves inside the folder, outside `.git`, `.missedcase` and `node_modules`. Report text is never executed.
- **Private evidence.** Runs are listed by directory name and read through `fault report`. The extension offers no `evaluate`, `design` or `replay --record` command and never passes hidden or record files.
- **Cancellation.** Windows uses `taskkill /T`. Elsewhere the extension freezes and kills the CLI's descendants, including workers that lead their own process groups. A process whose parent already exited can escape. The CLI's temporary copies are not removed after a kill.

## Check it

From the repository root:

```sh
npm ci --ignore-scripts
npm run build
npm test --prefix integrations/vscode
```

The tests create temporary Git repositories and run the built CLI. They cover stale sources, a regression with a surviving mutation, replay, workspace exclusion for Node, a planted `git.exe` (Windows only), path containment, process-tree cancellation and each command through a stand-in for the editor API. That stand-in is not VS Code: it cannot show how dialogs, progress or panels look.

To package, run `npx --yes @vscode/vsce@4.1.1 package --no-dependencies --out fault.vsix` in `integrations/vscode`, and keep the archive out of Git.
