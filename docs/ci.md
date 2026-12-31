# ouput fault_ in GitHub Actions

The [Verify workflow](https://github.com/madebyouput/fault/blob/main/.github/workflows/verify.yml) runs tests across operating systems, installs the archive on Node 24 and 26 and exercises the [composite action](https://github.com/madebyouput/fault/blob/main/action.yml). Its evidence job checks the portable path contract in [missedcase.json](https://github.com/madebyouput/fault/blob/main/missedcase.json). The job summary identifies the revision, run ID and observed results. A commit with no applicable operators has no mutation score. This action handles public checks. Run [independent evaluation](VERIFICATION.md) on a separate evaluator-controlled runner.

Both macOS jobs, Node 24 and Node 26, run on Intel and execute the same verification and package tests. Node 24 ran on Apple Silicon until 30 December 2026, when hosted ARM64 runners stopped being assigned. A successful run covers macOS x64. It leaves macOS ARM64 unverified.

## Rattle on Linux

The manual [Rattle Linux workflow](https://github.com/madebyouput/fault/blob/main/.github/workflows/rattle.yml) checks a synthetic contract change with the built Fault CLI, then runs [the coupon experiment](https://github.com/madebyouput/fault/blob/main/examples/rattle/check.sh) on Ubuntu x86-64 with AVX2. Run `gh workflow run rattle.yml --repo madebyouput/fault --ref main` from a reviewed revision of this fork. The workflow uses the unofficial [rattle-tools 0.2.0 full image](https://github.com/rattle-tools/rattle-toolchain), pinned by Linux image digest. It checks the embedded compiler hash and upstream revision. The non-root container has no network, no extra capabilities, and only the example directory mounted read-only. Standard library proof results come from the image. This is a trust assumption, not a source bootstrap.

The [successful run](https://github.com/madebyouput/fault/actions/runs/52818549887) accepted the full contract, rejected the boundary mutation with a proof goal, accepted the same mutation under the weaker range-only contract, then compiled and ran the latter with proofs enabled. It returned 0 at hour 18. The original precondition covers only unsigned hours below 19. The host-side audit is independent of the compiler and does not evaluate propositions.

## Add a check to a trusted repository

Install `@madebyouput/fault` as a dev dependency, commit the lockfile and configure the [baseline and cases](configuration.md). The action runs the installed CLI, falling back to a local `missedcase` package only when the scoped package is absent. In the fork itself use `npm run build` and `uses: ./`. For another repository, replace `REVIEWED_COMMIT_SHA` below with the full commit ID of the reviewed fork. The action performs no install or build.

```yaml
name: Regression evidence
on: pull_request
permissions:
  contents: read
jobs:
  verify:
    runs-on: ubuntu-latest
    timeout-minutes: 8
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1
        with:
          fetch-depth: 0
          persist-credentials: false
      - uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce
        with:
          node-version: '26.15.1'
          package-manager-cache: false
      - run: npm ci --ignore-scripts
      - uses: madebyouput/fault@REVIEWED_COMMIT_SHA
        id: evidence
        with:
          base: ${{ github.event.pull_request.base.sha }}
          profile: quick
          enforce: 'false'
          upload-artifact: 'false'
```

Pin the reviewed action to a full commit in production. The default checkout evaluates the PR merge commit. Setting `base` restricts mutations to the diff from the merge base. Without this input the action scans the configured sources. Set `config` to select another project JSON file. Use unique `artifact-name` values for matrix jobs.

The action writes a job summary and exposes `run-id` and `exit-code`. Set `upload-artifact: 'true'` only when the full JSON report, Markdown summary and JUnit XML can be shared with everyone who can access the artifact. It is retained for 14 days. The `artifact-url` output is empty when uploads are disabled. A malformed or missing report fails the action. For valid reports the default is informational. Set `enforce: 'true'` to fail on exit code 1 or 2. An optional `min-score` applies to the original suite. Enforcing a threshold when no variants ran results in incomplete evidence.

Use synthetic data only. Review the [security boundary](../SECURITY.md) before enabling a workflow. Keep fork jobs off privileged runners and never pass secrets to the test environment.
