# Nexus Kit Usage Guide (New vs. Existing Projects)

<p align="center">
  <b>English</b> · <a href="GUIDE.vi.md">Tiếng Việt</a>
</p>

This guide covers setting up and running `nexus-kit` in two scenarios:
- **Track A (Greenfield):** A new project with no existing files.
- **Track B (Brownfield):** An existing repository that already has source code, `README.md`, `.gitignore`, or a custom directory layout (such as a monorepo).

> **Prerequisite:** Node.js `>=18`. Install globally with `npm install -g create-nexus-kit` if you prefer the short `nexus-kit` command over `npx create-nexus-kit@latest`.

---

## 1. Quick Comparison

| Item | Track A: New Project | Track B: Existing Project |
| :--- | :--- | :--- |
| **Working directory** | Parent directory (e.g. `~/projects`) | Root of your existing repository |
| **Init command** | `npx create-nexus-kit@latest my-app --preset nextjs --with-hooks --with-agent-hooks` | `npx create-nexus-kit@latest . --with-hooks --with-agent-hooks` *(include the trailing `.`)* |
| **Existing files** | Created from scratch | Skipped by default (`[SKIPPED]`). Overwritten only with `--force` |
| **Guarded paths** | Defaults (`src/`, `lib/`, `app/`, `packages/`, etc.) | Configure real paths in `.specify/config.json` (`guardedPaths`) |
| **IDE adapters** | Generates all 6 adapters (Antigravity, Claude Code, Cursor, Windsurf, Cline, Copilot) | Skips existing rule files; merge references to `.specify/constitution.md` and `.agents/skills/` manually |
| **Runtime & Git gates** | Installed via `--with-hooks --with-agent-hooks` | Installed anytime via `init-hooks` and `init-agent-hooks` |
| **First spec** | Plan the initial feature | Write specs for upcoming changes; no need to retroactively spec legacy code |

---

## 2. Setup by Scenario

### Track A: New Project

1. **Scaffold with preset and hooks:**
   ```bash
   cd ~/projects
   npx create-nexus-kit@latest my-app --preset nextjs --with-hooks --with-agent-hooks
   cd my-app
   ```
   Available presets (`--preset`): `nextjs`, `fastapi`, `nestjs`, `react`, `node`.

   This creates:
   - `.specify/` (`constitution.md`, `templates/spec-template.md`, `tasks/`)
   - `.agents/skills/` (`sdd-planner`, `sdd-coder`, `sdd-verifier`)
   - 6 IDE adapters (`AGENTS.md`, `CLAUDE.md`, `.cursor/rules/nexus-kit.mdc`, `.windsurfrules`, `.clinerules`, `.github/copilot-instructions.md`)
   - Git pre-commit hook (`.git/hooks/pre-commit`, when inside a Git repo) and runtime hooks (`.agents/hooks.json`, `.claude/settings.json`, `.cursor/hooks.json`)

2. **Verify setup:**
   ```bash
   npx create-nexus-kit@latest --doctor
   ```
   Expected result: `0 failed`.

### Track B: Existing Project

1. **Initialize at the repository root (with trailing `.`):**
   ```bash
   cd /path/to/your-project
   npx create-nexus-kit@latest . --with-hooks --with-agent-hooks
   ```
   Omitting `.` creates a `nexus-kit-app/` subdirectory instead of initializing the root. Existing files (`README.md`, `.gitignore`, etc.) are never overwritten unless `--force` is passed.

2. **Configure tech stack and guarded paths:**
   - Update line 4 of `.specify/constitution.md` with your stack.
   - If your codebase uses non-standard directories or a monorepo layout, add `.specify/config.json`:
     ```json
     {
       "guardedPaths": ["frontend/src/**", "backend/**", "packages/*/src/**"],
       "allowTestEdits": true
     }
     ```
   - Or declare `- **GUARDED PATHS:** \`frontend/src/**\`, \`backend/**\`` in `.specify/constitution.md`.

3. **Verify integration:**
   ```bash
   npx create-nexus-kit@latest --doctor
   ```
   If `--doctor` warns that a pre-existing `AGENTS.md` or `CLAUDE.md` is missing cross-references, add mentions of `.specify/constitution.md` and `.agents/skills/` to that file.

---

## 3. Daily 4-Phase Workflow

```text
1. Plan (/sdd-planner)  ->  2. Approve (--approve)  ->  3. Implement (/sdd-coder)  ->  4. Verify (/sdd-verifier)
```

### Phase 1: Plan (`sdd-planner`)
Prompt your AI IDE:
> *"Use `sdd-planner` to draft a spec for [feature/change]. Do not write code yet."*

The agent reads `.specify/constitution.md`, clarifies requirements, defines `Target Path`, `In-Scope` / `Out-of-Scope`, NFRs, and testable Acceptance Criteria (`AC-1`..`AC-N`), and writes `.specify/tasks/001-feature-spec.md` (`Status: Draft`).

### Phase 2: Human Review & Approval (`--approve`)
Inspect the spec, then seal its canonical SHA-256 hash from your terminal (agents cannot self-approve):
```bash
npx create-nexus-kit@latest --approve .specify/tasks/001-feature-spec.md
# Optional reviewer name:
npx create-nexus-kit@latest --approve .specify/tasks/001-feature-spec.md --by "Your Name"
```
This opens an **Active Spec Lease** granting write permission strictly to the paths listed in `Target Path`.

### Phase 3: Implement & Test (`sdd-coder`)
Prompt your AI IDE:
> *"Implement `.specify/tasks/001-feature-spec.md`."*

The agent verifies `--verify-spec`, writes tests (TDD Red-Green-Refactor), and implements only within `Target Path`. Runtime hooks (`hook-gate`) block edits to guarded files outside that lease.

### Phase 4: Audit & Close (`sdd-verifier`)
Prompt your AI IDE:
> *"Use `sdd-verifier` to audit and close `.specify/tasks/001-feature-spec.md`."*

The verifier checks git diff scope, rejects trivial tests, checks off `- [x]` for each verified AC, sets `Status: Completed`, and runs `--doctor` and `board`. Marking a spec `Completed` automatically **closes its write lease** (checking `[x]` and updating `Status` does not invalidate `Approved-Hash`).

---

## 4. Changing Requirements (Change Management)

If requirements change after `--approve`:
1. Do not edit the spec body and continue coding (both `hook-gate` and `pre-commit` will reject hash drift).
2. Ask `sdd-planner` to bump `Version` (e.g., `1.0.0` -> `1.1.0`), add a `## Change Log` entry, reset `Status` to `In Review`, and reset `Approved-Hash` to `Pending`.
3. Re-review and run `npx create-nexus-kit@latest --approve <spec-file>` before resuming implementation.

---

## 5. Optional Integrations

- **Spec Status Board:** `npx create-nexus-kit@latest board` (add `--json` for scripts).
- **MCP Server:** Configure `"command": "npx", "args": ["create-nexus-kit@latest", "mcp"]` in `.cursor/mcp.json` or Claude Desktop to expose 7 read/verify/audit tools.
- **CI Pull Request Gate:** Run `npx create-nexus-kit@latest guard --base origin/main --strict` or use the composite GitHub Action `TranHuuQuyet/nexus-kit@v2.6.2`.
- **Emergency Human Hotfix:** Include `[skip-spec]` in the commit message when a human authorizes bypassing the spec gate.

---

## 6. Troubleshooting

| Symptom | Cause | Fix |
| :--- | :--- | :--- |
| `--doctor` reports missing files right after init | Omitted trailing `.` in an existing project, creating `nexus-kit-app/` instead | Run `npx create-nexus-kit@latest .`, move any edits from `nexus-kit-app/.specify/`, then `rm -rf nexus-kit-app` |
| Runtime hook blocks edits to a file covered by an older spec | That spec is already `Completed` or `Superseded` (write lease closed) | Draft and `--approve` a new spec covering the file, or follow Change Management to bump `Version` and re-approve |
| `[WARN] TECH STACK placeholder is unconfigured` | Line 4 of `.specify/constitution.md` still holds the default placeholder | Replace the placeholder in `.specify/constitution.md` (or scaffold with `--preset`) and re-run `--doctor` |
| `Spec drift detected!` from `--verify-spec` or `pre-commit` | Spec content changed after `--approve` was stamped | Review the spec diff; if intentional, re-run `npx create-nexus-kit@latest --approve <spec-file>` |
| Skills do not appear in the IDE | Wrong workspace root open or chat predates setup | Open the project root containing `.agents/skills/` and start a new conversation |
