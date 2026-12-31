# VS Code Marketplace and Open VSX

Access date: 2026-12-31. Extension source: `integrations/vscode/`.

## VS Code Marketplace

**Verdict: ready after a publisher, an icon and a README edit.**

Sources:

- <https://code.visualstudio.com/api/working-with-extensions/publishing-extension>
- <https://code.visualstudio.com/api/references/extension-manifest>

### Eligibility

| Requirement | Fault today |
| --- | --- |
| `name`, `version`, `publisher`, `engines.vscode` | `fault`, `0.1.0`, `madebyouput`, `^1.90.0` |
| Publisher created with a Microsoft account. ID is permanent | Missing |
| Extension name unique in the Marketplace | A search showed no extension named `fault` or `ouput fault_`. Not proof |
| Icon at least 128x128, not SVG | Missing |
| README and CHANGELOG images over `https`, no untrusted SVG | No images |
| At most 30 keywords | None yet |

Packaging a copy with `@vscode/vsce@4.1.1` succeeded (6 files, 5.65 KB).

### Changes

Copy `brand/isotipo.png` (1024x1024) to `integrations/vscode/icon.png`, then in that `package.json`:

```json
{
  "icon": "icon.png",
  "keywords": ["mutation-testing", "regression-testing", "testing"],
  "homepage": "https://github.com/madebyouput/fault#readme",
  "bugs": { "url": "https://github.com/madebyouput/fault/issues" }
}
```

Replace the README's "Install from source" section with Marketplace install steps, and keep the note that `@madebyouput/fault` must be installed in the project.

### Validate

```sh
cd integrations/vscode
npm test                                   # after building the CLI at the root
npx --yes @vscode/vsce@4.1.1 ls
npx --yes @vscode/vsce@4.1.1 package --no-dependencies --out fault.vsix
code --install-extension fault.vsix
```

### Publish (human)

1. Go to <https://marketplace.visualstudio.com/manage>, sign in, **Create publisher**, ID `madebyouput`.
2. First release: upload `fault.vsix` on that page. No token needed.
3. Later releases: on the publisher, **Trusted Publishing**, **Create** (owner `madebyouput`, repository `fault`, workflow file, environment). Then, with `id-token: write`, `npx @vscode/vsce@4.1.1 publish --oidc` (needs vsce 4.0.0+ and Node 22+).

Do not set up a PAT: global Azure DevOps PATs are retired on **January 27, 2027**.

### Limitations

Removing an extension permanently reserves its name. A deleted version number cannot be reused. The command ID `missedcase.inspect` collides with the legacy extension if both are installed.

## Open VSX

**Verdict: ready after account, agreement and namespace.**

Sources:

- <https://github.com/eclipse-openvsx/openvsx/wiki/Publishing-Extensions>
- <https://github.com/eclipse-openvsx/openvsx/wiki/Namespace-Access>

The `madebyouput` namespace returned 404 (unclaimed).

### Steps (human)

1. Create an account at <https://accounts.eclipse.org/user/register> and fill **GitHub Username** with the account used on open-vsx.org.
2. Sign in to <https://open-vsx.org> with GitHub, **Settings**, **Log in with Eclipse**, then **Show Publisher Agreement** and **Agree**.
3. **Settings**, **Access Tokens**, **Generate New Token**.
4. Create the namespace and publish the same VSIX:

   ```sh
   npx ovsx@1.5.0 create-namespace madebyouput -p <token>
   npx ovsx@1.5.0 publish fault.vsix -p <token>
   ```

5. To show as verified, open an ownership claim issue at <https://github.com/EclipseFdn/open-vsx.org/issues/new/choose>.

Pass the token through an environment secret, not shell history. `ovsx` needs Node 22+. Uploads may be scanned for secrets, blocklisted files and look-alike namespaces. Creating a namespace does not make you its owner.
