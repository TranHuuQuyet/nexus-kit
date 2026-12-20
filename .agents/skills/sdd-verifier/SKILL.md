---
name: sdd-verifier
description: Skill to verify and audit implemented code against approved task specifications, integrity hashes, and constitution guardrails.
---
# SDD Verifier Skill

## When to use
Trigger this skill immediately after `sdd-coder` finishes implementing code, before committing or opening a pull request, or when the user asks to audit whether a task in `.specify/tasks/` is genuinely complete.

## Hard Guardrails
- **ZERO TRUST AUDIT**: Never assume an implementation works or matches the spec by memory. Read the actual source files and observe live command outputs.
- **NO PARTIAL PASSES**: All Acceptance Criteria (`AC-1`..`AC-N`) and all tests must pass without skipped assertions. Never mark `Status: Completed` if any AC remains unchecked (`- [ ]`).
- **INTERFACE-TO-CODE PARITY GATE**: Fail verification if actual exported function/class/type signatures or failure shapes in code diverge from the spec's approved public interface ("talking one way, coding another").
- **ANTI-FAKE TEST & EXECUTION PROOF GATE**: Never accept tests with empty bodies, trivial assertions (e.g. `expect(true).toBe(true)`), skipped checks, or over-mocking that bypasses real logic execution. Require observed live execution output (`exit 0`).
- **SCOPE INTEGRITY GATE**: Fail verification if unstaged/staged git changes include files outside the spec's `Target Path` or unauthorized dependencies in `package.json`.

## Workflow
1. **Extract Spec Contract & Integrity**:
   - Read the target specification document in `.specify/tasks/`.
   - Verify `Approved-Hash` integrity has not drifted unexpectedly during implementation.
   - Extract the approved Public Interface signatures, Acceptance Criteria (`AC-1`, `AC-2`...), `In-Scope` bounds, `Out-of-Scope` prohibitions, Non-Functional Requirements (NFRs), and `Edge Cases`.
2. **Git Diff Scope & Dependency Leak Check**:
   - Run `git status --porcelain` and `git diff --name-only` to verify all changed files are strictly within `Target Path` and `In-Scope`.
   - Inspect package manifests (e.g. `package.json`) to confirm zero unauthorized dependencies were added.
3. **Interface-to-Code Parity & Deep Module / Anti-Sprawl Audit**:
   - Compare every exported symbol, parameter shape, return type, and error behavior in `src/` 1-to-1 against `## 2. Public Interface & Deep Module Map` in the spec.
   - Inspect newly added files in `git diff`: flag unnecessary **shallow wrapper** / pass-through files (exempting legitimate `types.*`, `constants.*`, `index.*` contract/barrel files) and flag **god-files** mixing unrelated domain responsibilities.
4. **Anti-Fake Test & Quality Audit**:
   - Inspect all written test files to verify boundary-first coverage with affirmative and negative assertions (no empty tests, skipped assertions, or over-mocking of the unit under test).
5. **Run Automated Gates (Real Execution Proof)**:
   - Execute project tests, type checks, linters, `npx create-nexus-kit --doctor`, and (where applicable) a real CLI/entrypoint smoke check directly in the terminal. Observe actual **Execution Proof** (`exit 0`).
6. **Build Traceability Matrix, Finalize & Emit Status Board**:
   - Map every Acceptance Criterion to exact file paths, line ranges, and observed test evidence (`[PASSED]` or `[FAILED]`).
   - Verify compliance with `.specify/constitution.md` (explicit types, no `any`, structured validation, explicit error handling).
   - Only if 100% of checks pass: mark ACs as `- [x]` and update `Status` to `Completed`. Otherwise block completion and hand specific remediation items back to `sdd-coder`.
   - Always conclude your response by displaying the live **Spec Status Board** in chat: prefer MCP resource `nexus://board`, otherwise run `nexus-kit board` / `npx create-nexus-kit board`, or if offline/sandboxed render a Markdown table (`ID | Ver | Status | Integrity | Criteria | Progress | Title`) directly from `.specify/tasks/`.

## Agent Handoff Protocol
- **Remediation Handoff**: If any Acceptance Criteria, interface parity check, or tests fail during verification, reject completion and immediately hand off a structured remediation checklist back to `sdd-coder` (e.g. `/sdd-coder`).
- **Completion Handoff**: When 100% of Acceptance Criteria pass, mark `Status: Completed`, render the final Spec Status Board, and signal task closure to the user and team.
