# skills.sh

**Verdict: discovery works today. Announce after the npm publish**, because the skill calls the installed CLI. Access date: 2026-12-31.

Sources:

- <https://skills.sh/docs>, <https://skills.sh/docs/cli>, <https://skills.sh/docs/faq>
- <https://github.com/vercel-labs/skills> (`README.md`, `docs/creating-skills.md`, `docs/commands.md`, `docs/troubleshooting.md`)
- <https://agentskills.io/specification>

## How it works

- No submission or review. `npx skills add <owner>/<repo>` clones the source. Skills appear on the leaderboard from anonymous install telemetry.
- Discovery walks a root `SKILL.md`, `skills/` up to 3 levels, and per-agent folders such as `.agents/skills/`. It also reads `.claude-plugin` manifests.
- Required frontmatter: `name` (matching the folder, lowercase and hyphens, at most 64) and `description` (at most 1024).
- The CLI needs Node.js 22.20+.
- There are periodic security audits of listed skills.

## Fault today

`npx skills add <local checkout> --list` (skills 1.13.1, telemetry off) found **two** skills: `fault` and `missedcase`. No file needs to be added.

```sh
npx skills add madebyouput/fault --skill fault
```

`npx skills sync` also links skills from installed npm packages. Both folders are in the package `files`, so users who install `@madebyouput/fault` can pick them up that way.

## Optional

- **Hide the legacy skill.** Two near-identical skills compete for the same requests. Adding this to `skills/missedcase/SKILL.md` hides it from default discovery, at the cost of requiring `INSTALL_INTERNAL_SKILLS=1` to install it. Owner's call, since it touches compatibility.

  ```yaml
  metadata:
    internal: true
  ```

- README badge: `[![skills.sh](https://skills.sh/b/madebyouput/fault)](https://skills.sh/madebyouput/fault)`
- `skills.sh.json` is only needed for non-standard paths.

## Validate

```sh
DISABLE_TELEMETRY=1 npx skills add . --list
skills-ref validate ./skills/fault
```

`skills-ref` was not run here.

## Human action

None. No account is needed. A real install with telemetry on is what creates the listing. Do not script installs to inflate counts.
