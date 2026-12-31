# FE-003 · A broken commit that passes because of a link

**Date:** 2026-12-31. **Environment:** Windows 11, Node 26.7.0, npm 11.19.0, Git 2.55.0.

**Question.** In an npm workspace, which files do the tests load when a copy of the project shares `node_modules` with the original checkout?

**Setup.** A workspace package `@demo/rule` accepts through hour 18. A second Git worktree commits a version that always returns `false`. Two tests import `@demo/rule`.

| `node_modules` in the worktree | Result on the broken commit |
| --- | --- |
| Its own `npm install` | 1 passed, 1 failed |
| A link to the main checkout's folder | **2 passed** |

The installed package is itself a link to `packages/rule`. Through the shared folder it leads to the main checkout, so the tests never load the code under review.

**Fault had the same defect.** Before 0.1.0, `fault check` shared `node_modules` with its temporary copy and could pass a broken commit in a workspace. Independent testing of the package found it before publication. Workspace links now lead to the copied revision. The test `tests workspace packages from the commit instead of the checkout` in `tests/e2e/environments.test.ts` fails on the earlier code.

**A second round found two more routes.** An installed plugin that imports a workspace package resolved it from the checkout. pnpm and Yarn copy a `file:` folder when they install it, so the tests used that copy. Both could pass a broken commit. Fault now redirects those copies and rebuilds, inside the temporary project, each installed package that depends on repository code. We repeated good, broken, fixed and removed-package commits with npm 11.19.0, pnpm 12.31.0 and Yarn 4 with its `node-modules` and `pnpm` linkers. Each gave the expected result. A third round tried 30 layouts and found six that still used the installed copy, such as pnpm overrides, cut store names and Yarn `resolutions`. Fault now reads where pnpm and Yarn recorded each copy. We repeated 28 of those layouts on three states each: a good commit, a broken commit with good files, and a good commit with broken files. All 84 checks matched the commit. An installed package that imports a workspace package without declaring it still loads the checkout.

**Prior art.** This is not a new finding. Several projects reported it for worktrees used by coding agents, for example [flywheel #460](https://github.com/suzworx/flywheel/issues/460), [bmad-module-ultracode-goal #253](https://github.com/armelhbobdad/bmad-module-ultracode-goal/issues/253) and [3d-kanban #120](https://github.com/devellaoy/3d-kanban/pull/120). StrykerJS has a related report about [aliases that leave its sandbox](https://github.com/stryker-mutator/stryker-js/issues/3068). We read these through search summaries and did not run those projects.

**Reproduce**

```sh
# in a repository with "workspaces": ["packages/*"] and an installed node_modules
git worktree add ../copy -b try-it
cd ../copy
ln -s ../main/node_modules node_modules
# break packages/rule here, then run the tests. They still pass.
```

**Next step.** `fault doctor` could warn when a workspace package resolves outside the repository root.
