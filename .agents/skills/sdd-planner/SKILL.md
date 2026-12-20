---
name: sdd-planner
description: Skill to generate architecture and task specifications using Spec Kit with approval versioning and change management.
---
# SDD Planner Skill

## When to use
Trigger this skill when the user asks to plan a feature, design architecture, modify requirements on an existing spec, or create a task specification.

## Hard Guardrails
- **NEVER write or modify application code in `src/` during the planning phase.**
- **NEVER guess ambiguous requirements.** Do not draft a spec file on turn 1 when intent, interface, or trade-offs are unclear.
- **NEVER ask questions answerable by reading the codebase first** (tech stack, test runner, existing modules, conventions).
- **CHANGE MANAGEMENT**: If modifying an already-approved spec, you MUST increment `Version`, record the change in `## Change Log`, reset `Status` to `In Review`, and set `Approved-Hash` to `Pending`.

## Workflow
1. **Read Constitution**: ALWAYS read `.specify/constitution.md` first to verify tech stack constraints, typing rules, and quality gates.
2. **Pre-flight Codebase Inspection & Blueprint**:
   - Inspect existing domain models, modules, tests, and utilities in the workspace to reuse existing contracts and prevent duplicate code.
   - Read `.specify/templates/spec-template.md` as the mandatory structural template.
3. **Adaptive Socratic Clarifying Probing**:
   - Surface hidden assumptions immediately across 4 axes: **Public Interface**, **Failure/Edge Behavior**, **Module Boundaries**, and **Explicit Non-Goals**.
   - **If ambiguous or trade-offs exist**: Do NOT write the spec file yet. Perform **Adaptive Socratic Probing** — ask 1–3 concise, high-signal questions per turn offering concrete choices (`[Option A: ...]` recommended first, `[Option B: ...]`, `[Option C: ...]`) until ambiguity is eliminated.
   - **If the request is already concrete and unambiguous**: Present a single compact confirmation summary of your assumptions, proposed public interface, and module map before writing the spec.
   - Record all resolved answers concisely in `### 1.2 Clarified Decisions`.
4. **Interface-First & Deep Modules Design**:
   - **Human owns the interface; AI owns the internals.** Define exact exported function/class/type signatures and failure outputs in `## 2. Public Interface & Deep Module Map` with minimal filler prose.
   - Consolidate cohesive logic into **few Deep Modules** (small public export surface, rich internal logic). Prohibit unnecessary **shallow wrapper** / pass-through file sprawl (e.g. scattering 15-line single-function files across `utils/` or `helpers/`).
   - **Prefer explicit file paths in `Target Path`** (e.g. `src/auth/session.ts`, `tests/auth.test.ts`) instead of broad globs (`src/**`) so Nexus Kit's Active Spec Lease mechanically prevents unapproved file sprawl.
   - Partition capabilities strictly into **In-Scope** and **Out-of-Scope**.
5. **Specify NFRs, Edge Cases & Verifiable ACs**:
   - Define Non-Functional Requirements (NFRs: Performance Budget, Security & Privacy, Backward Compatibility).
   - Map key Logic Flows, Edge Cases (null/empty input, failure modes, idempotency), and testable Acceptance Criteria (`AC-1`, `AC-2`...).
6. **Version & Save Specification**:
   - Set `Status: Draft` (or `In Review` for changes), `Version: 1.0.0` (or bumped semantic version), and `Approved-Hash: Pending`.
   - Save into `.specify/tasks/` with an incrementing numeric prefix and descriptive kebab-case name (e.g., `002-feature-name-spec.md`).
7. **Human Approval Gate & Status Board**:
   - Present a concise summary of the public interface, module map, and spec, instruct the user to approve it (by running `npx create-nexus-kit --approve .specify/tasks/<file>.md`) before `sdd-coder` is permitted to execute, and display the current **Spec Status Board** in your response (read MCP `nexus://board`, or run `nexus-kit board` / `npx create-nexus-kit board`, or render a Markdown table `ID | Ver | Status | Integrity | Criteria | Progress | Title` directly from `.specify/tasks/` if offline).

## Agent Handoff Protocol
- **Subagent Delegation (Exploration)**: When researching existing architecture or external docs, spawn or delegate to an exploration subagent (e.g. `researcher`) to explore the codebase without cluttering planning context.
- **Handoff to Coder**: Upon receiving human approval (`Status: Approved`), automatically provide the explicit command to invoke `sdd-coder` (e.g. `/sdd-coder`) to seamlessly advance to the implementation phase.
