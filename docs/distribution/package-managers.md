# Homebrew, Scoop, WinGet

Access date: 2026-12-31. Fault is normally a per-project dev dependency, so these are optional conveniences for a global `fault` command. None was tested: there is no Homebrew or Scoop run behind this page.

## Homebrew

**Verdict: own tap ready after the npm publish. homebrew-core NOT APPLICABLE now.**

Sources:

- <https://docs.brew.sh/How-to-Create-and-Maintain-a-Tap>, <https://docs.brew.sh/Tap-Trust>
- <https://docs.brew.sh/Language-Specific-Formulae>, <https://docs.brew.sh/Formula-Cookbook>
- <https://docs.brew.sh/Acceptable-Formulae>, <https://docs.brew.sh/Package-Acceptance-Policy>

### Why not core

A self-submitted GitHub project needs 90 forks, 90 watchers or 225 stars (30, 30 or 75 otherwise), counted on the canonical repository, not a code-hosting fork. A fork that replaces its original needs extra conditions. A separately named fork may qualify later.

### Tap formula, `madebyouput/homebrew-tap`, `Formula/fault.rb`

```ruby
class Fault < Formula
  desc "Check whether JavaScript and TypeScript tests catch a specific regression"
  homepage "https://github.com/madebyouput/fault"
  url "https://registry.npmjs.org/@madebyouput/fault/-/fault-0.1.0.tgz"
  sha256 "REPLACE_AFTER_PUBLISH"
  license "MIT"

  depends_on "node"

  def install
    system "npm", "install", *std_npm_args
    bin.install_symlink libexec.glob("bin/*")
  end

  test do
    assert_match version.to_s, shell_output("#{bin}/fault --version")
  end
end
```

The `node` formula was at 26.15.1, which satisfies `>=24.12.0`. This also links `missedcase`.

```sh
brew tap-new madebyouput/homebrew-tap          # human: create and push the repository
brew style madebyouput/tap/fault
brew audit --new --formula madebyouput/tap/fault
brew install --build-from-source madebyouput/tap/fault
brew test madebyouput/tap/fault
```

Users run `brew install madebyouput/tap/fault`. Since Homebrew 6.0.0 third-party taps need trust, and installing by full name trusts that formula only. `std_npm_args` applies a release cooldown to npm downloads, so check how it treats a freshly published version.

## Scoop

**Verdict: main bucket NOT APPLICABLE. Own bucket needs testing, or a self-contained build.**

Sources: <https://github.com/ScoopInstaller/Scoop/wiki/App-Manifests>, <https://github.com/ScoopInstaller/Scoop/wiki/Buckets>, <https://github.com/ScoopInstaller/Scoop/wiki/Criteria-for-including-apps-in-the-main-bucket>

The main bucket asks for a widely used tool (for GitHub, at least 500 stars and 150 forks) with no elaborate install scripts.

The npm tarball has no `node_modules`, so an own-bucket manifest must install dependencies itself. Untested draft:

```json
{
  "version": "0.1.0",
  "description": "Check whether JavaScript and TypeScript tests catch a specific regression",
  "homepage": "https://github.com/madebyouput/fault",
  "license": "MIT",
  "depends": "nodejs",
  "url": "https://registry.npmjs.org/@madebyouput/fault/-/fault-0.1.0.tgz#/fault.tar.gz",
  "hash": "REPLACE_AFTER_PUBLISH",
  "extract_dir": "package",
  "pre_install": "Set-Content \"$dir\\fault.cmd\" '@node \"%~dp0dist\\cli.js\" %*'",
  "post_install": "npm install --omit=dev --ignore-scripts --no-audit --no-fund --prefix \"$dir\"",
  "bin": "fault.cmd"
}
```

Test with `scoop install .\fault.json` in a disposable Windows environment. **Human:** create the bucket repository (there is a `ScoopInstaller/BucketTemplate`). Until then, `npm install -g @madebyouput/fault` covers Windows users.

## WinGet

**Verdict: NOT APPLICABLE.**

Sources:

- <https://learn.microsoft.com/windows/package-manager/package/manifest>
- <https://learn.microsoft.com/windows/package-manager/package/repository>
- <https://learn.microsoft.com/windows/package-manager/package/windows-package-manager-policies>
- <https://github.com/microsoft/winget-cli> (installer schema 1.12.0)

Installer types are `msix`, `msi`, `appx`, `exe`, `zip`, `inno`, `nullsoft`, `wix`, `burn`, `pwa`, `portable` and `font`. There is no npm or script type. Reaching WinGet means shipping a standalone executable or installer, which is product work, then a pull request to `microsoft/winget-pkgs` with validation and review.
