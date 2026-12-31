# GitHub Actions Marketplace

**Verdict: ready after the agreement, 2FA and a name check.** Access date: 2026-12-31.

Sources:

- <https://docs.github.com/en/actions/how-tos/create-and-publish-actions/publish-in-github-marketplace>
- <https://docs.github.com/en/actions/reference/workflows-and-actions/metadata-syntax>

## Requirements against `action.yml`

| Requirement | Status |
| --- | --- |
| Public repository | Met |
| One `action.yml` at the root | Met |
| `name` unique across Marketplace actions | `ouput fault_`. Checked by GitHub when releasing |
| `name` not a user, organization or category | No space-containing login is possible. Note that `fault` alone **is** a user, so do not rename to it |
| `name`, `description` present | Met. Description is 67 characters |
| Maximum description length | Not documented |
| Branding | Optional |
| Marketplace Developer Agreement accepted by the owner | Human step |
| 2FA to publish | Human step |
| Review by GitHub | None when requirements are met |
| Restriction on forks | Not documented |
| Restriction on workflow files | The current page lists none |

The same page also says, in prose, that the repository should "only include the metadata file, code, and files necessary for the action". This repository holds the whole CLI, docs and benchmarks. The listed requirements do not mention it and enforcement is not documented. If GitHub rejects the listing for that, the fix is a small separate action repository.

## Proposed addition to `action.yml`

`shield` is in the supported icon list and `gray-dark` in the color list.

```yaml
branding:
  icon: shield
  color: gray-dark
```

## What users must know

The action runs the CLI **already installed** in their project. It performs no install or build, and needs Node.js 24.12+ on `PATH`. The Marketplace page shows the repository README, so add a section like this:

```yaml
- uses: actions/checkout@<full-sha>
  with:
    fetch-depth: 0
    persist-credentials: false
- uses: actions/setup-node@<full-sha>
  with:
    node-version: '26.15.1'
- run: npm ci --ignore-scripts   # @madebyouput/fault as a devDependency
- uses: madebyouput/fault@<full-sha-of-v0.1.0>
```

`docs/ci.md` already recommends full commit pins. A floating `v0` tag is not needed, and immutable releases cannot move their tag.

## Steps (human)

1. Open `action.yml` on GitHub and click **Draft a release** in the banner.
2. Under "Release Action", tick **Publish this Action to the GitHub Marketplace**. If disabled, follow the link to accept the Developer Agreement.
3. Fix any metadata warning until "Everything looks good!".
4. Pick a primary category, tag `v0.1.0`, a title, then **Publish release** and complete 2FA.

To withdraw: edit each release and clear the checkbox.

## Validate locally

No official offline validator is documented. The `evidence` job in `.github/workflows/verify.yml` exercises `uses: ./`. Test the pinned SHA from a second, synthetic repository before publishing.
