<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/banner-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/banner-light.svg" />
    <img src="docs/assets/banner-light.svg" alt="Nexus Kit — Spec-Driven Development for AI Agents" width="560" />
  </picture>
</p>

<p align="center">
  <b>English</b> | <a href="README.vi.md"><b>Tiếng Việt</b></a>
</p>

<h3 align="center">
  Stop AI Vibe Coding. Every AI code edit requires a human-approved specification — enforced at Runtime, Pre-Commit, MCP, and CI/CD.
</h3>

<p align="center">
  <a href="https://www.npmjs.com/package/create-nexus-kit"><img src="https://img.shields.io/npm/v/create-nexus-kit.svg" alt="npm version" /></a>
  <a href="https://www.npmjs.com/package/create-nexus-kit"><img src="https://img.shields.io/npm/dt/create-nexus-kit.svg" alt="npm downloads" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue.svg" alt="License: MIT" /></a>
  <a href="https://github.com/TranHuuQuyet/nexus-kit/actions"><img src="https://github.com/TranHuuQuyet/nexus-kit/actions/workflows/ci.yml/badge.svg" alt="CI Status" /></a>
  <a href="create-nexus-kit/package.json"><img src="https://img.shields.io/badge/dependencies-0-success" alt="Zero Dependencies" /></a>
  <a href="create-nexus-kit/package.json"><img src="https://img.shields.io/badge/node-%3E%3D18.0.0-brightgreen" alt="Node.js >= 18" /></a>
</p>

---

## Why Nexus Kit?

Prompt-only rules (`AGENTS.md`, `CLAUDE.md`, `.cursorrules`) are polite suggestions — AI agents still drift out of scope, skip tests, or edit production code without a plan. **Nexus Kit** turns Spec-Driven Development (SDD) into **deterministic, zero-dependency hard gates** across your IDE, Git, MCP, and CI/CD.

| Without Nexus Kit (Prompt-Only Rules) | With Nexus Kit (`v2.6.0`) |
| :--- | :--- |
| AI edits `src/` or `app/` freely without an approved spec ("vibe coding") | **Runtime Agent Hooks (`<50ms` offline)** intercept `PreToolUse` in Antigravity, Claude Code & Cursor and physically block unleased writes |
| Old `Completed` specs act as a permanent license to keep editing forever | **Active Spec Lease** closes write leases when a spec is `Completed`/`Superseded` and blocks no-op touches, status downgrades & hash cloning |
| AI can edit config/hooks, run `git commit --no-verify`, or self-approve | **Policy & Shell Hard Gate** blocks tampering with `.specify/`, hook configs, `.git/hooks`, `core.hooksPath`, `--no-verify`, and `--approve` |
| Works only on one IDE or requires heavy frameworks/dependencies | **Zero third-party dependencies** (Node.js `>=18` built-ins only), works standalone across **6 AI IDEs** and monorepo `guardedPaths` globs |

---

## 30-Second Quick Start

```bash
# 1. Scaffold a new project with Git pre-commit + Cross-IDE Runtime Hooks
npx create-nexus-kit@latest my-app --preset nextjs --with-hooks --with-agent-hooks

# 2. Or add Nexus Kit safely into an existing repo (never overwrites existing files)
npx create-nexus-kit@latest . --with-hooks --with-agent-hooks

# 3. Verify your governance setup & view the live Spec Status Board
npx create-nexus-kit@latest --doctor
npx create-nexus-kit@latest board
```

<details>
<summary><b>More installation methods (Global CLI & Shell Script)</b></summary>

```bash
# Global install (enables short `nexus-kit` command)
npm install -g create-nexus-kit
nexus-kit init-hooks          # Install Git pre-commit hard gate
nexus-kit init-agent-hooks    # Install Antigravity, Claude Code & Cursor runtime hooks

# Zero-Node Shell Script installer
curl -sL https://raw.githubusercontent.com/TranHuuQuyet/nexus-kit/main/create-nexus-kit/install.sh | bash -s -- --with-hooks --with-agent-hooks
```

</details>

---

## See It In Action

<p align="center">
  <img src="docs/assets/demo.gif" alt="Nexus Kit Runtime Hook blocking un-specced AI edit, human approval, and live Spec Status Board" width="88%" />
</p>

---

## How It Works: 4-Layer Deterministic Defense

```mermaid
flowchart LR
    AI["AI Agent\n(Antigravity · Claude · Cursor)"] --> L1

    subgraph Defense["Nexus Kit 4-Layer Enforcement"]
        direction LR
        L1["1. Runtime Hook\nPreToolUse / Stop\n(<50ms offline)"]
        L2["2. Git Pre-Commit\nSHA-256 + Active Lease\n+ Anti-Reopen"]
        L3["3. Native MCP Server\n7 Tools · 3 Resources\n+ Sampling Audit"]
        L4["4. CI/CD Guard\nPR Diff + Policy Tamper\n+ Step Summary"]
        L1 --> L2 --> L3 --> L4
    end

    L4 --> Main["Protected main branch\n(100% Spec-Backed Code)"]
```

### Configurable `guardedPaths` (Monorepos, Fullstack, Polyglot)
No hardcoded `src/` lock-in. Configure which paths require an Active Spec Lease using linear-time ReDoS-safe globs (`src/**`, `app/**`, `packages/*/src/**`):

- **Option 1 — `.specify/config.json` (highest priority):**
  ```json
  {
    "guardedPaths": ["src/**", "app/**", "packages/*/src/**"],
    "allowTestEdits": true
  }
  ```
- **Option 2 — `.specify/constitution.md`:**
  ```markdown
  - **GUARDED PATHS:** `src/**`, `packages/*/src/**`
  ```

---

## Supported AI IDEs & Harnesses

| IDE / Agent | Rules Adapter | Agent Skills (`SKILL.md`) | Runtime Hooks (`PreToolUse`/`Stop`) | Native MCP |
| :--- | :--- | :---: | :---: | :---: |
| **Google Antigravity** | `AGENTS.md` | `.agents/skills/` | `.agents/hooks.json` | Verified |
| **Claude Code** | `CLAUDE.md` | `.agents/skills/` | `.claude/settings.json` | Verified |
| **Cursor IDE** | `.cursor/rules/nexus-kit.mdc` | `.agents/skills/` | `.cursor/hooks.json` (`failClosed: true`) | Verified |
| **Windsurf Cascade** | `.windsurfrules` | `.agents/skills/` | — | Verified |
| **Cline / Roo Code** | `.clinerules` | `.agents/skills/` | — | Verified |
| **GitHub Copilot** | `.github/copilot-instructions.md` | `.agents/skills/` | — | — |

---

## Daily SDD Workflow

```text
1. Plan (/sdd-planner) ➔ 2. Human Approve (--approve) ➔ 3. Code (/sdd-coder) ➔ 4. Verify (/sdd-verifier)
```

1. **Plan (`/sdd-planner`)**: Ask your AI IDE to plan a feature. It reads `.specify/constitution.md`, asks clarifying questions, and drafts `.specify/tasks/001-feature-spec.md` (`Status: Draft`) with explicit `Target Path`, NFRs, and testable Acceptance Criteria (`AC-1`..`AC-N`).
2. **Human Approval Gate (`--approve`)**: Review the spec and lock its cryptographic SHA-256 hash in your terminal *(AI agents can never self-approve)*:
   ```bash
   npx create-nexus-kit@latest --approve .specify/tasks/001-feature-spec.md
   ```
3. **Implement (`/sdd-coder`)**: The agent verifies `--verify-spec`, unlocks the **Active Spec Lease** strictly for `Target Path`, and implements via TDD Red-Green-Refactor.
4. **Verify & Close (`/sdd-verifier`)**: Audits scope leaks, runs anti-fake test checks, verifies every AC (`- [x]`), sets `Status: Completed` (automatically closing the write lease), and runs `--doctor`.

---

## Native MCP Server & CI/CD GitHub Action

### 1. Native MCP Server (`stdio`, Zero Dependencies)
Add to `.cursor/mcp.json`, Claude Desktop (`claude_desktop_config.json`), or your Antigravity MCP config:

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

- **7 Tools:** `nexus_check_constitution`, `nexus_get_specs`, `nexus_verify_spec`, `nexus_check_write_lease`, `nexus_audit_compliance`, `nexus_create_spec`, `nexus_doctor` *(approval is intentionally excluded to prevent AI self-approval)*
- **3 Resources:** `nexus://constitution`, `nexus://specs`, `nexus://board`
- **3 Prompts:** `sdd_plan`, `sdd_implement`, `sdd_verify`

### 2. GitHub Action (`Nexus Kit Guard`)
Enforce Active Spec Leases and detect hash drift or policy tampering on every Pull Request:

```yaml
name: Nexus Kit Spec Guard
on: [pull_request]
jobs:
  spec-guard:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - uses: TranHuuQuyet/nexus-kit@v2.6.0
        with:
          strict: 'true'
          comment-pr: 'true'
```

---

## CLI Reference & Presets

<details>
<summary><b>All CLI Commands & Flags</b></summary>

```bash
# Scaffolding & Hook Setup
npx create-nexus-kit@latest [dir] [--preset nextjs|fastapi|nestjs|react|node] [--with-hooks] [--with-agent-hooks] [--force]
npx create-nexus-kit@latest init-hooks [dir] [--force]
npx create-nexus-kit@latest init-agent-hooks [dir] [--harness all|antigravity|claude|cursor] [--force]

# Spec Lifecycle & Verification
npx create-nexus-kit@latest --approve .specify/tasks/001-feature-spec.md
npx create-nexus-kit@latest --verify-spec .specify/tasks/001-feature-spec.md
npx create-nexus-kit@latest board [--json]
npx create-nexus-kit@latest --doctor

# Runtime Gate, CI Guard & MCP
npx create-nexus-kit@latest hook-gate [dir] [--harness auto|antigravity|claude|cursor] [--event auto|PreToolUse|Stop]
npx create-nexus-kit@latest guard [dir] [--base origin/main] [--strict] [--warn-only] [--json]
npx create-nexus-kit@latest mcp
```

**Tech Stack Presets (`--preset`):** `nextjs` (`next`), `fastapi` (`python`), `nestjs` (`nest`), `react` (`vite`), `node` (`minimal`).

</details>

<details>
<summary><b>Repository Structure & Upstream Compatibility</b></summary>

Nexus Kit works **standalone out of the box** while staying 100% compatible with [Spec Kit](https://github.com/github/spec-kit) (`.specify/`) and [Agent Skills](https://github.com/anthropics/agent-skills) (`.agents/skills/*/SKILL.md`).

```text
nexus-kit/
├── .specify/                         # Constitution, config.json, templates & versioned task specs
├── .agents/skills/                   # sdd-planner, sdd-coder, sdd-verifier (SKILL.md)
├── .agents/hooks.json                # Antigravity PreToolUse / Stop runtime hooks (installed locally)
├── .claude/settings.json             # Claude Code PreToolUse / Stop runtime hooks (installed locally)
├── .cursor/hooks.json                # Cursor preToolUse / beforeShellExecution / stop hooks
├── AGENTS.md / CLAUDE.md / ...       # Verified IDE adapters across 6 AI coding environments
├── action.yml                        # Reusable GitHub Action (Nexus Kit Guard)
├── create-nexus-kit/                 # Zero-dependency npm CLI package
└── docs/assets/                      # Visual assets & demo scripts
```

</details>

---

## License & Governance

- **License:** [MIT License](LICENSE) © 2026 [Tran Huu Quyet](https://github.com/TranHuuQuyet).
- **Upstream Standards:** Compatible with [Spec Kit](https://github.com/github/spec-kit) and [Agent Skills](https://github.com/anthropics/agent-skills).
- **Disclaimer:** Provided "AS IS", without warranty of any kind. Users remain responsible for reviewing, testing, and approving all AI-generated code prior to production deployment.
