---
name: sdd-coder
description: Skill to write code strictly based on approved, non-stale specifications.
---
# SDD Coder Skill

## When to use
Trigger this skill when the user asks to implement code or complete a task that has already been planned and approved in the `.specify/tasks/` directory.

## Hard Guardrails
- **NO SPEC, NO CODE**: Refuse to write code if no corresponding specification exists in `.specify/tasks/`. Redirect to `sdd-planner` instead.
- **APPROVAL & DRIFT GATE**: NEVER implement a spec whose `Status` is `Draft`, `In Review`, or `Superseded`, or whose `Approved-Hash` fails integrity verification (`npx create-nexus-kit --verify-spec <spec-path>`). If requirements changed after approval, stop and require human re-approval first.
- **INTERFACE FIDELITY**: Implement the **exact** public interface, exported symbol names, parameter shapes, and return/error types approved in the spec. Never silently rename functions, change signatures, or claim compliance in prose while diverging in code.
- **ZERO SCOPE CREEP & DEEP MODULES**: Implement ONLY items in `In-Scope` inside the explicit `Target Path` files. Keep cohesive logic inside approved Deep Modules; never spawn unapproved shallow wrapper/helper files.
- **NO HALLUCINATED DEPENDENCIES**: Never install third-party packages not authorized in the spec or `.specify/constitution.md`.
- **BOUNDED SELF-HEALING & NO FAKE PASSES**: Never lower the quality bar to force tests to pass (never delete tests, skip assertions, or write trivial checks). Auto-remediation is bounded to a maximum of 3 iterations; if unresolved, halt and escalate.

## Workflow
1. **Verify Approval & Integrity Gate**:
   - Read the target specification in `.specify/tasks/` completely.
   - Verify `Status` is `Approved` or `In Progress`.
   - Run `npx create-nexus-kit --verify-spec .specify/tasks/<spec-file>.md` (or verify `Approved-Hash`) to confirm the spec is neither unapproved nor stale/modified since approval.
2. **Enforce Constitution & Public Interface Contracts**:
   - Read `.specify/constitution.md` to honor tech stack, strict typing (no `any` or blind casts), and error handling standards.
   - Lock onto the exact exported signatures and Deep Module boundaries defined in `## 2. Public Interface & Deep Module Map`.
3. **Mandatory Boundary-First TDD Red-Green-Refactor Loop**:
   - **Step 3.1: Red Phase (Test First)**:
     * Author **Boundary-First** automated tests targeting the spec's public interface, every Acceptance Criterion (`AC-1`..`AC-N`), and documented Edge Cases before editing implementation files in `src/`.
     * Prefer real boundaries (temp directories, in-memory stores, real CLI/HTTP calls) over mocking the unit under test.
     * Execute the test runner and **observe genuine failure (`Red`)** due to missing implementation before coding.
   - **Step 3.2: Green Phase (Minimal Deep Implementation)**:
     * Write clean, cohesive, type-safe code inside the approved Deep Modules in `src/` matching the spec's exact public interface.
     * Execute the test suite and **observe exit code 0 (`Green`)** with zero skipped tests or warnings.
   - **Step 3.3: Refactor Phase (Hardening)**:
     * Simplify internals, remove duplication without introducing shallow pass-through wrappers, and explicitly handle every Edge Case (never leave empty `catch {}` blocks or unhandled promises). Re-run tests to confirm green.
4. **Bounded Self-Healing**:
   - If tests, type checks, or linters fail, read the full stack trace to fix the root cause (maximum 3 iterations).
   - If still failing after 3 attempts, halt immediately and report the diagnostic log to the user.
5. **Handover to Verifier & Status Board**: Invoke `sdd-verifier` to audit the implementation against all Acceptance Criteria before claiming task completion, and include the updated **Spec Status Board** in your chat report (via MCP `nexus://board`, CLI `nexus-kit board`, or Markdown fallback table from `.specify/tasks/`).

## Agent Handoff Protocol
- **Subagent Delegation (Isolated TDD)**: When executing extensive test suites or refactoring, delegate test execution to an isolated subagent or background task runner.
- **Handoff to Verifier**: Once the Boundary-First TDD Red-Green loop passes with exit code 0, conclude your turn by directly prompting invocation of `sdd-verifier` (e.g. `/sdd-verifier`) along with the live Spec Status Board.
