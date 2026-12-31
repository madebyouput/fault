# GitHub Releases

**Verdict: ready once the `v0.1.0` tag exists.** Access date: 2026-12-31.

Sources:

- <https://docs.github.com/en/repositories/releasing-projects-on-github/managing-releases-in-a-repository>
- <https://docs.github.com/en/code-security/concepts/supply-chain-security/immutable-releases>
- <https://docs.github.com/en/code-security/how-tos/secure-your-supply-chain/establish-provenance-and-integrity/prevent-release-changes>

## State today

- Public repository, a fork of `DevModee/missedcase`, owned by the organization `madebyouput`.
- No releases. Seven inherited tags: `v0.1.0-alpha.1`, `v0.2.0-beta.1`, `v1.0.0`, `v1.1.0`, `v1.2.0`, `v1.3.0`, `v1.3.1`.
- `v0.1.0` is unused.

## Decision before the first release: inherited tags

`uses: madebyouput/fault@v1.3.1` and `gemini extensions install ... --ref v1.3.1` resolve to **upstream MissedCase code** under the Ouput name, and `v1.x` looks newer than `v0.1.0`. Options:

1. Keep them and say in the README and release notes that `v1.x` tags are upstream history.
2. Delete them from the fork. Upstream keeps them. Anyone already pinning a tag on the fork would break.

This is the owner's call. Nothing was deleted.

## Steps (human)

1. Enable immutability: **Settings**, **Releases**, **Enable release immutability**. It applies to later releases only, locks the tag and assets, and still allows editing title and notes. A deleted immutable release's tag name cannot be reused.
2. Draft the release from `action.yml` so the Marketplace checkbox is offered ([Marketplace](github-actions-marketplace.md)).
3. Title `ouput fault_ 0.1.0`. Notes from the `CHANGELOG.md` section.
4. Publish.

Equivalent CLI draft (the Marketplace box is still ticked in the web UI):

```sh
gh release create v0.1.0 --verify-tag --draft --title "ouput fault_ 0.1.0" --notes-file notes.md
```

## Assets

Attach **none** for 0.1.0. Gemini CLI treats a single generic release asset as the extension archive. An npm tarball has its files under `package/`, so `gemini-extension.json` would not be at the root. With no asset it uses the source. Behavior with several unrelated assets is not documented ([Gemini](gemini-opencode.md)).

npm already hosts the tarball with provenance. With immutability on, assets cannot be added after publishing.

## Validate

```sh
gh release view v0.1.0 --repo madebyouput/fault
git ls-remote --tags origin v0.1.0
```

## Limitations

The "latest" label is assigned by semantic version unless set by hand. It considers releases, and the inherited tags have none.
