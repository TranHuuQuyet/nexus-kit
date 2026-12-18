<p align="center">
  <img src="docs/assets/logo.svg" alt="nexus-kit" width="160" />
</p>

<h1 align="center">nexus-kit</h1>

<p align="center">
  Spec-driven write gates for AI coding agents.
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/create-nexus-kit"><img src="https://img.shields.io/npm/v/create-nexus-kit.svg" alt="npm version" /></a>
  <a href="https://github.com/TranHuuQuyet/nexus-kit/actions/workflows/ci.yml"><img src="https://github.com/TranHuuQuyet/nexus-kit/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="MIT License" /></a>
  <a href="create-nexus-kit/package.json"><img src="https://img.shields.io/badge/node-%3E%3D18-brightgreen.svg" alt="Node >= 18" /></a>
  <a href="create-nexus-kit/package.json"><img src="https://img.shields.io/badge/dependencies-0-lightgrey.svg" alt="Zero Dependencies" /></a>
</p>

<p align="center">
  <b>English</b> · <a href="README.vi.md">Tiếng Việt</a>
</p>

---

Markdown instruction files (`AGENTS.md`, `CLAUDE.md`, `.cursorrules`) are advisory; coding agents routinely ignore them during long sessions or touch files outside the task scope.

`nexus-kit` enforces specification-first workflows mechanically. Code inside configured guarded paths cannot be edited, committed, or merged unless an active specification in `.specify/tasks/` covers that path and carries a valid human-stamped SHA-256 hash.

<p align="center">
  <img src="docs/assets/demo.gif" alt="nexus-kit runtime hook blocking an unapproved write, human approval, and spec status board" width="88%" />
</p>

## Install

Requires Node.js `>=18`. Zero external dependencies.

```bash
# New project
npx create-nexus-kit@latest my-app --preset nextjs --with-hooks --with-agent-hooks

# Existing repository (skips existing files by default)
npx create-nexus-kit@latest . --with-hooks --with-agent-hooks
```

<details>
<summary>Global CLI & shell installer</summary>

```bash
# Global install (exposes the short `nexus-kit` binary)
npm install -g create-nexus-kit
nexus-kit init-hooks
nexus-kit init-agent-hooks

# Shell script (no Node.js required for scaffolding)
curl -sL https://raw.githubusercontent.com/TranHuuQuyet/nexus-kit/main/create-nexus-kit/install.sh | bash -s -- --with-hooks --with-agent-hooks
```

</details>

## How it works

Enforcement runs at four points using the same path matcher and spec lease rules:

1. **Runtime hooks (`hook-gate`)**: Integrates with `PreToolUse` and `Stop` hooks in Antigravity, Claude Code, and Cursor. Runs offline in under 50ms. Blocks writes to guarded paths without an active spec, blocks edits to `.specify/config.json` / `.specify/constitution.md` / hook configs / `.git/**`, and blocks shell bypasses (`git commit --no-verify`, `core.hooksPath`, `nexus-kit --approve`).
2. **Git pre-commit (`init-hooks`)**: Verifies staged guarded files against active specs, validates SHA-256 hashes, and rejects no-op touches, status downgrades, or hash clones from already-closed specs in `HEAD`.
3. **MCP server (`mcp`)**: Exposes read/verify/audit tools over `stdio` so agents can inspect constitution rules, check write leases, and run compliance audits. Spec approval is intentionally omitted from MCP.
4. **CI pull request gate (`guard`)**: Audits PR diffs against the base branch, detects policy weakening in `.specify/config.json`, and writes a Markdown summary to `$GITHUB_STEP_SUMMARY` or a PR comment.

### Active spec lease

A specification grants write access to its `Target Path` only while its status is `Approved` or `In Progress` and its content matches `Approved-Hash`. Once marked `Completed` or `Superseded`, the lease closes automatically. Re-opening a closed spec requires bumping `Version`, resetting `Approved-Hash` to `Pending`, and re-running `--approve`.

## Workflow

```text
1. Plan (/sdd-planner)  ->  Draft .specify/tasks/001-feature-spec.md
2. Approve (human)      ->  nexus-kit --approve .specify/tasks/001-feature-spec.md
3. Implement            ->  Agent edits files within Target Path + writes tests
4. Verify               ->  Check ACs [x], set Status: Completed, run nexus-kit --doctor
```

Useful daily commands:

```bash
nexus-kit --approve .specify/tasks/001-feature-spec.md   # Stamp SHA-256 hash (human only)
nexus-kit --verify-spec .specify/tasks/001-feature-spec.md
nexus-kit board                                          # Print spec status table (--json supported)
nexus-kit --doctor                                       # Validate specs, hashes, skills, adapters, hooks
```

Test files (`*.test.*`, `*.spec.*`, `tests/**`) remain editable by default (`allowTestEdits: true`) so TDD works before implementation. For urgent hotfixes, a human can include `[skip-spec]` in the commit message.

## Configuration

Guarded paths default to common source directories (`src/`, `lib/`, `app/`, `packages/`, etc.) and support linear-time globs (`*`, `**`). Override them in `.specify/config.json`:

```json
{
  "guardedPaths": ["src/**", "app/**", "packages/*/src/**"],
  "allowTestEdits": true
}
```

Or declare them in `.specify/constitution.md`:

```markdown
- **GUARDED PATHS:** `src/**`, `packages/*/src/**`
```

## IDE support

| Environment | Rules file | Skills | Runtime hooks | MCP |
| :--- | :--- | :---: | :---: | :---: |
| Antigravity | `AGENTS.md` | `.agents/skills/` | `.agents/hooks.json` | Yes |
| Claude Code | `CLAUDE.md` | `.agents/skills/` | `.claude/settings.json` | Yes |
| Cursor | `.cursor/rules/nexus-kit.mdc` | `.agents/skills/` | `.cursor/hooks.json` | Yes |
| Windsurf | `.windsurfrules` | `.agents/skills/` | — | Yes |
| Cline / Roo Code | `.clinerules` | `.agents/skills/` | — | Yes |
| GitHub Copilot | `.github/copilot-instructions.md` | `.agents/skills/` | — | — |

## MCP server

Add to `.cursor/mcp.json`, Claude Desktop (`claude_desktop_config.json`), or Antigravity MCP settings:

```json
{
  "mcpServers": {
    "nexus-kit": {
      "command": "npx",
      "args": ["create-nexus-kit@latest", "mcp"]
    }
  }
}
```

- **Tools**: `nexus_check_constitution`, `nexus_get_specs`, `nexus_verify_spec`, `nexus_check_write_lease`, `nexus_audit_compliance`, `nexus_create_spec`, `nexus_doctor`
- **Resources**: `nexus://constitution`, `nexus://specs`, `nexus://board`
- **Prompts**: `sdd_plan`, `sdd_implement`, `sdd_verify`

## GitHub Action

```yaml
name: Nexus Kit Guard
on: [pull_request]
jobs:
  spec-guard:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - uses: TranHuuQuyet/nexus-kit@v2.6.1
        with:
          strict: 'true'
          comment-pr: 'true'
```

## CLI reference

<details>
<summary>All subcommands, flags, and presets</summary>

```bash
nexus-kit [dir] [--preset nextjs|fastapi|nestjs|react|node] [--with-hooks] [--with-agent-hooks] [--force]
nexus-kit init-hooks [dir] [--force]
nexus-kit init-agent-hooks [dir] [--harness all|antigravity|claude|cursor] [--force]
nexus-kit hook-gate [dir] [--harness auto|antigravity|claude|cursor] [--event auto|PreToolUse|Stop]
nexus-kit --approve <spec-file>
nexus-kit --verify-spec <spec-file>
nexus-kit board [--json]
nexus-kit guard [dir] [--base origin/main] [--strict] [--warn-only] [--json]
nexus-kit mcp
nexus-kit --doctor [dir]
```

Built-in presets (`--preset`): `nextjs`, `fastapi`, `nestjs`, `react`, `node`.

Compatible with [Spec Kit](https://github.com/github/spec-kit) (`.specify/`) and [Agent Skills](https://github.com/anthropics/agent-skills) (`.agents/skills/*/SKILL.md`), with no runtime dependency on either repository.

</details>

## License

[MIT](LICENSE) © 2026 [Tran Huu Quyet](https://github.com/TranHuuQuyet)
