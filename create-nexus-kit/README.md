<p align="center">
  <img src="https://raw.githubusercontent.com/TranHuuQuyet/nexus-kit/main/docs/assets/logo.svg" alt="nexus-kit" width="150" />
</p>

<h1 align="center">create-nexus-kit</h1>

<p align="center">
  Spec-driven write gates for AI coding agents.
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/create-nexus-kit"><img src="https://img.shields.io/npm/v/create-nexus-kit.svg" alt="npm version" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="MIT License" /></a>
  <a href="package.json"><img src="https://img.shields.io/badge/node-%3E%3D18-brightgreen.svg" alt="Node >= 18" /></a>
  <a href="package.json"><img src="https://img.shields.io/badge/dependencies-0-lightgrey.svg" alt="Zero Dependencies" /></a>
</p>

---

`create-nexus-kit` scaffolds and enforces specification-first workflows for AI coding agents (Antigravity, Claude Code, Cursor, Windsurf, Cline, GitHub Copilot). Zero external dependencies; requires Node.js `>=18`.

<p align="center">
  <img src="https://raw.githubusercontent.com/TranHuuQuyet/nexus-kit/main/docs/assets/demo.gif" alt="nexus-kit runtime hook demo" width="88%" />
</p>

## Usage

```bash
# New project with Git pre-commit + runtime agent hooks
npx create-nexus-kit@latest my-app --preset nextjs --with-hooks --with-agent-hooks

# Existing repository (skips existing files by default)
npx create-nexus-kit@latest . --with-hooks --with-agent-hooks

# Install hooks separately
npx create-nexus-kit@latest init-hooks
npx create-nexus-kit@latest init-agent-hooks

# Daily commands
npx create-nexus-kit@latest --approve .specify/tasks/001-feature-spec.md
npx create-nexus-kit@latest board
npx create-nexus-kit@latest guard --base origin/main --strict
npx create-nexus-kit@latest --doctor
```

### MCP server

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

## Documentation

Full documentation, configuration options, and GitHub Action setup: [github.com/TranHuuQuyet/nexus-kit](https://github.com/TranHuuQuyet/nexus-kit)

## License

MIT © 2026 [Tran Huu Quyet](https://github.com/TranHuuQuyet)
