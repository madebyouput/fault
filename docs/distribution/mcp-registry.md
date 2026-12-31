# Official MCP Registry

**Verdict: ready after npm carries `mcpName`.** The registry is in **preview**: breaking changes or data resets may happen. Access date: 2026-12-31.

Sources:

- <https://modelcontextprotocol.io/registry/quickstart> (read from the source file in <https://github.com/modelcontextprotocol/registry>, with its `authentication`, `package-types` and `github-actions` pages)
- <https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json>
- <https://modelcontextprotocol.io/docs/2026-07-28/learn/versioning>
- <https://modelcontextprotocol.io/specification/2026-07-28/basic/versioning>
- <https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/stdio>

## Requirements

1. The package is on the public npm registry. The registry stores metadata only.
2. The published `package.json` has `mcpName` equal to `server.json` `name`.
3. GitHub auth means the name starts with `io.github.madebyouput/`.
4. `description` is at most 100 characters.

### Organization namespace

`madebyouput` is an organization. `mcp-publisher login github` (device flow) **cannot** publish to organization namespaces. Use GitHub Actions OIDC (recommended below), or a token with `read:org` (classic) or Members read-only (fine-grained) belonging to an organization **owner**.

## `server.json` proposal (repository root)

Validated against the 2025-12-11 schema with the repository's `ajv`. The description is 93 characters.

```json
{
  "$schema": "https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json",
  "name": "io.github.madebyouput/fault",
  "title": "ouput fault_",
  "description": "Read-only access to saved ouput fault_ runs: verdicts, surviving mutations and replay status.",
  "repository": { "url": "https://github.com/madebyouput/fault", "source": "github" },
  "version": "0.1.0",
  "websiteUrl": "https://github.com/madebyouput/fault#readme",
  "packages": [
    {
      "registryType": "npm",
      "registryBaseUrl": "https://registry.npmjs.org",
      "identifier": "@madebyouput/fault",
      "version": "0.1.0",
      "runtimeHint": "npx",
      "transport": { "type": "stdio" },
      "packageArguments": [{ "type": "positional", "value": "mcp" }]
    }
  ]
}
```

## `.github/workflows/publish-mcp.yml` proposal

Follows the registry's GitHub Actions page. v1.8.63 was the latest publisher release on the access date.

```yaml
name: Publish MCP metadata
on: workflow_dispatch

permissions:
  contents: read

jobs:
  registry:
    runs-on: ubuntu-latest
    environment: release
    timeout-minutes: 20
    permissions:
      contents: read
      id-token: write
    env:
      MCP_PUBLISHER_VERSION: v1.8.63
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with:
          persist-credentials: false
      - uses: sigstore/cosign-installer@6f9f17788090df1f26f669e9d70d6ae9567deba6 # v4.1.2
      - name: Download and verify mcp-publisher
        run: |
          set -euo pipefail
          archive="mcp-publisher_linux_amd64.tar.gz"
          base="https://github.com/modelcontextprotocol/registry/releases/download/${MCP_PUBLISHER_VERSION}"
          curl -fsSLo "$archive" "$base/$archive"
          curl -fsSLo "$archive.sigstore.json" "$base/$archive.sigstore.json"
          cosign verify-blob \
            --bundle "$archive.sigstore.json" \
            --certificate-identity "https://github.com/modelcontextprotocol/registry/.github/workflows/release.yml@refs/tags/${MCP_PUBLISHER_VERSION}" \
            --certificate-oidc-issuer "https://token.actions.githubusercontent.com" \
            "$archive"
          tar xzf "$archive" mcp-publisher
      - run: ./mcp-publisher validate server.json
      - run: ./mcp-publisher wait-for-npm --timeout=10m server.json
      - run: ./mcp-publisher login github-oidc
      - run: ./mcp-publisher publish
```

## Validate locally

```sh
mcp-publisher validate server.json     # no publish
```

`mcp-publisher` was not downloaded here.

## Protocol version

The current revision is **2026-07-28**. It removes the `initialize` handshake in favor of per-request metadata and `server/discover`. `src/mcp.ts` implements the handshake and answers `2025-06-18`.

| Client | Result with Fault today |
| --- | --- |
| Handshake-era | Works |
| Supports both eras | Works: the `server/discover` probe gets an error (`-32002`, observed) and it falls back to `initialize` |
| 2026-07-28 only | Fails |

Not a registry requirement. Worth scheduling as product work.

## Limitations to state in the listing or README

- The server reads reports from its **working directory**. A client must start it in the project root. `server.json` cannot express that. A `--root` option or project-directory variable support would be product work.
- It needs Node.js 24.12+. The schema has no field for it.
- It is read-only and runs no tests. It only finds runs the CLI has already saved.
- The legacy names `missedcase` (server) and `missedcase_report` (tool) stay for compatibility.

After publishing, check `npx -y @madebyouput/fault@0.1.0 mcp` from a project with a saved run.
