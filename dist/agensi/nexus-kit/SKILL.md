---
name: nexus-kit
description: "Enforce disciplined Spec-Driven Development (SDD) to eliminate AI vibe coding. Use whenever asked to design architecture, plan a feature, implement code, or verify changes against requirements."
---

# Nexus Kit — Spec-Driven Development (SDD) Orchestrator

Nexus Kit bridges specification governance (Spec Kit conventions) with deterministic AI execution. It runs standalone out of the box—no external repositories required—while staying 100% compatible with Spec Kit and Agent Skills ecosystems.

## Hard Guardrails

1. **NO SPEC, NO CODE**: Never write or modify application source code until an approved specification exists in `.specify/tasks/`.
2. **APPROVAL & DRIFT GATE**: Never implement a spec with `Status: Draft`, `In Review`, or `Superseded`, or a spec whose requirements changed after approval without re-approval.
3. **STRICT SCOPE LOCK**: Implement ONLY items listed under `In-Scope`. Do not hallucinate extra endpoints, dependencies, or unsolicited refactors outside scope.
4. **DETERMINISTIC OUTPUTS**: Require explicit types, structured validation schemas, explicit error handling (no silent empty `catch` blocks), and automated tests.

## When to use

- User requests a new feature, module, API, UI component, or refactor.
- User asks to plan architecture or generate a task specification.
- User asks to implement or audit an existing specification in `.specify/tasks/`.

## Workflow

### Step 0: Workspace Bootstrap (Automatic)
Check whether `.specify/constitution.md` and `.specify/templates/spec-template.md` exist in the current workspace:
- If missing, initialize `.specify/` directly from the bundled assets ([`constitution.md`](./assets/constitution.md) and [`spec-template.md`](./assets/spec-template.md)) and create `.specify/tasks/`.
- Optionally mention [CLI & IDE Setup](./references/cli-workflow.md) if the user wants cryptographic SHA-256 spec verification (`npx create-nexus-kit@latest`).

### Step 1: Plan (`sdd-planner` Phase)
1. Read `.specify/constitution.md` to enforce tech stack and engineering guidelines.
2. Inspect existing codebase and load `.specify/templates/spec-template.md` as the mandatory specification structure.
3. If requirements are ambiguous, perform Socratic Clarifying Probing (offer concrete architectural options A/B/C) to eliminate hidden assumptions.
4. Define explicit **In-Scope** / **Out-of-Scope** bounds, Domain Models / Schemas, Non-Functional Requirements (NFRs), Mermaid Logic Flows, Edge Cases, and testable Acceptance Criteria (`AC-1`, `AC-2`...).
5. Save into `.specify/tasks/XXX-feature-name-spec.md` with `Status: Draft` and `Version: 1.0.0`.
6. **STOP** and ask the user to review and approve the spec before writing any code.

### Step 2: Human Approval & Change Management Gate
- Wait for explicit human approval (`Status: Approved`), or if using the CLI, have the user run:
  `npx create-nexus-kit@latest --approve .specify/tasks/<spec-file>.md`
- **Change Management**: If requirements change after approval, increment `Version`, record the update in `## Change Log`, reset `Status` to `In Review` (and `Approved-Hash` to `Pending`), and wait for fresh human approval.

### Step 3: Implement (`sdd-coder` Phase)
1. Read the target spec in `.specify/tasks/` completely and confirm `Status` is `Approved` or `In Progress` (run `npx create-nexus-kit@latest --verify-spec <spec-path>` if the CLI is available).
2. Execute the **Mandatory TDD Red-Green-Refactor Loop**:
   - **Red**: Author tests covering every Acceptance Criterion (`AC-1`..`AC-N`) first and verify failure.
   - **Green**: Write minimal, type-safe logic in `src/` to satisfy tests.
   - **Refactor**: Harden types (no `any`), remove duplication, and explicitly handle all documented edge cases.
3. Apply **Bounded Self-Healing**: Auto-diagnose and repair failures up to 3 iterations; never delete tests or fake passes.

### Step 4: Verify & Close (`sdd-verifier` Phase)
1. Perform Git Diff Scope & Dependency Leak check (`git diff --name-only`) to ensure no out-of-scope edits occurred.
2. Run **Anti-Fake Test Audit** to reject trivial assertions (e.g. `expect(true).toBe(true)`) or excessive mocking.
3. Build a 1-to-1 Traceability Matrix mapping every Acceptance Criterion (`AC-1`..`AC-N`) to concrete code and passing test results.
4. Mark all verified ACs `- [x]` and update `Status` to `Completed` ONLY when 100% of checks pass (no partial passes).
5. Run `npx create-nexus-kit@latest guard` (or `nexus-kit guard`) and `--doctor` to verify CI spec enforcement and overall repository integrity.

## Active Spec Lease & Runtime Agent Hooks
- **Active Spec Lease**: Only `Approved` or `In Progress` specifications with valid SHA-256 hashes grant write leases to `guardedPaths` (configurable in `.specify/config.json` or `**GUARDED PATHS:**` in `.specify/constitution.md`, matched via linear-time ReDoS-safe globs with symlink & OS case-insensitivity protection). Historical `Completed` and `Superseded` specs automatically close write leases and reject no-op touch or status-downgrade re-opening.
- **Cross-IDE Runtime Hooks (`PreToolUse` & `Stop`)**: Run `npx create-nexus-kit@latest init-agent-hooks` (or scaffold with `--with-agent-hooks`) to install fast, offline local `hook-gate` interceptors (<50ms) for Antigravity (`.agents/hooks.json`), Claude Code (`.claude/settings.json`), and Cursor (`.cursor/hooks.json`), blocking unauthorized code edits, policy/hook self-tampering, `--no-verify`/`core.hooksPath` bypasses, and AI self-approval at runtime.

## Agent Handoff Protocol
- **Subagent Delegation**: Delegate deep codebase exploration or isolated TDD execution to dedicated subagents when supported by the host agent harness.
- **Handoff Chain**: Fluidly advance between phases: Planner triggers Coder upon approval (`/sdd-coder`), Coder triggers Verifier upon green tests (`/sdd-verifier`), and Verifier provides structured remediation back to Coder on failure or closes the task on success.
