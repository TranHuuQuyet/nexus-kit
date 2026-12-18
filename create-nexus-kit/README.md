<p align="center">
  <img src="https://raw.githubusercontent.com/TranHuuQuyet/nexus-kit/main/docs/assets/banner-light.svg" alt="Nexus Kit — Spec-Driven Development for AI Agents" width="520" />
</p>

<p align="center">
  <b>English</b> | <a href="https://github.com/TranHuuQuyet/nexus-kit/blob/main/README.vi.md"><b>Tiếng Việt</b></a>
</p>

<h3 align="center">
  Stop AI Vibe Coding. Deterministic Spec-Driven Development enforced at Runtime, Pre-Commit, MCP, and CI/CD.
</h3>

<p align="center">
  <a href="https://www.npmjs.com/package/create-nexus-kit"><img src="https://img.shields.io/npm/v/create-nexus-kit.svg" alt="npm version" /></a>
  <a href="https://www.npmjs.com/package/create-nexus-kit"><img src="https://img.shields.io/npm/dt/create-nexus-kit.svg" alt="npm downloads" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue.svg" alt="License: MIT" /></a>
  <a href="https://nodejs.org"><img src="https://img.shields.io/badge/node-%3E%3D18.0.0-brightgreen" alt="Node.js >= 18" /></a>
  <a href="package.json"><img src="https://img.shields.io/badge/dependencies-0-success" alt="Zero Dependencies" /></a>
</p>

---

<p align="center">
  <img src="https://raw.githubusercontent.com/TranHuuQuyet/nexus-kit/main/docs/assets/demo.gif" alt="Nexus Kit Runtime Hook Demo" width="88%" />
</p>

## Why `create-nexus-kit`?

Prompt-only rules (`AGENTS.md`, `CLAUDE.md`, `.cursorrules`) are easy for AI agents to ignore. **`create-nexus-kit`** is a **zero-dependency CLI** (Node.js `>=18` built-ins only) that enforces Spec-Driven Development (SDD) across **4 deterministic layers**:

1. **Cross-IDE Runtime Agent Hooks (`<50ms` offline):** Intercepts `PreToolUse` & `Stop` in **Antigravity**, **Claude Code**, and **Cursor** — blocking unleased code writes, policy self-tampering, `git commit --no-verify`, and AI `--approve` self-approval.
2. **Active Spec Lease & Git Pre-Commit Hard Gate:** Only `Approved`/`In Progress` specs with valid SHA-256 hashes grant write access to configurable `guardedPaths` (`.specify/config.json`). Historical `Completed` and `Superseded` specs automatically close write leases.
3. **Native MCP Server (`stdio`):** Exposes 7 tools (including `nexus_check_write_lease` and `nexus_audit_compliance`), 3 resources, and 3 prompts.
4. **CI/CD PR Enforcement (`nexus-kit guard`):** Audits PR diffs, blocks policy weakening, and posts Spec Status Boards to GitHub Actions Step Summaries & PR comments.

---

## 30-Second Quick Start

```bash
# Scaffold a new project with Git pre-commit + Cross-IDE Runtime Hooks
npx create-nexus-kit@latest my-app --preset nextjs --with-hooks --with-agent-hooks

# Add safely into an existing project (skips existing files by default)
npx create-nexus-kit@latest . --with-hooks --with-agent-hooks

# Install hooks individually into an existing repo
npx create-nexus-kit@latest init-hooks
npx create-nexus-kit@latest init-agent-hooks

# Approve a spec (human-only SHA-256 lock) & view Spec Status Board
npx create-nexus-kit@latest --approve .specify/tasks/001-feature-spec.md
npx create-nexus-kit@latest board
npx create-nexus-kit@latest --doctor
```

### Global Install (Short `nexus-kit` Alias)
```bash
npm install -g create-nexus-kit
nexus-kit board
nexus-kit guard --base origin/main --strict
nexus-kit mcp
```

### Native MCP Server Config (`.cursor/mcp.json` / Claude Desktop)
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

### Supported AI IDEs
- **Antigravity** (`AGENTS.md` + `.agents/hooks.json`)
- **Claude Code** (`CLAUDE.md` + `.claude/settings.json`)
- **Cursor IDE** (`.cursor/rules/nexus-kit.mdc` + `.cursor/hooks.json`)
- **Windsurf Cascade** (`.windsurfrules`), **Cline / Roo Code** (`.clinerules`), **GitHub Copilot** (`.github/copilot-instructions.md`)

---

## Full Documentation & Source
- Full English & Vietnamese docs, Mermaid architecture, and GitHub Action (`TranHuuQuyet/nexus-kit@v2.6.0`): **[github.com/TranHuuQuyet/nexus-kit](https://github.com/TranHuuQuyet/nexus-kit)**
- License: **MIT** © 2026 [Tran Huu Quyet](https://github.com/TranHuuQuyet)
