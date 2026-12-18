#!/usr/bin/env bash

set -e

# ANSI Color Codes
CYAN='\033[1;36m'
MAGENTA='\033[1;35m'
GREEN='\033[1;32m'
YELLOW='\033[1;33m'
BLUE='\033[1;34m'
RED='\033[1;31m'
DIM='\033[2m'
BOLD='\033[1m'
NC='\033[0m' # No Color

echo -e "${CYAN}${BOLD}"
cat << "EOF"
  _  _                     _  ___ _   
 | \| |_____ ___  _ ___   | |/ (_) |_ 
 | .` / -_) \ / || (_-<   | ' <| |  _|
 |_|\_\___/_\_\\_,_/__/   |_|\_\_|\__|
EOF
echo -e "${MAGENTA}${BOLD}  Spec-Driven Development (SDD) for AI Agents${NC}\n"

FORCE="false"
WITH_HOOKS="false"
WITH_AGENT_HOOKS="false"
PRESET=""
PROJECT_NAME=""

while [ $# -gt 0 ]; do
  case "$1" in
    --force|-f)
      FORCE="true"
      shift
      ;;
    --with-hooks)
      WITH_HOOKS="true"
      shift
      ;;
    --with-agent-hooks)
      WITH_AGENT_HOOKS="true"
      shift
      ;;
    --preset)
      PRESET="$2"
      shift 2
      ;;
    *)
      if [ -z "$PROJECT_NAME" ]; then
        PROJECT_NAME="$1"
      fi
      shift
      ;;
  esac
done

TECH_STACK="[Người dùng sẽ cập nhật công nghệ cụ thể tại đây]"
if [ -n "$PRESET" ]; then
  case "$PRESET" in
    nextjs|next)
      TECH_STACK="TypeScript 5, Next.js 15 (App Router), Tailwind CSS, Vitest, Zod"
      ;;
    fastapi|python)
      TECH_STACK="Python 3.12, FastAPI, Pydantic v2, Pytest, SQLAlchemy"
      ;;
    nestjs|nest)
      TECH_STACK="TypeScript 5, NestJS 10, Jest, Prisma"
      ;;
    react|vite)
      TECH_STACK="TypeScript 5, Vite, React 19, Tailwind CSS, Vitest"
      ;;
    node|minimal)
      TECH_STACK="Node.js 20+ (ES Modules), Vitest"
      ;;
    *)
      echo -e "${RED}[FAIL] Unknown preset '${PRESET}'. Valid presets are: nextjs, fastapi, nestjs, react, node${NC}"
      exit 1
      ;;
  esac
fi

PROJECT_NAME="${PROJECT_NAME:-nexus-kit-app}"

if [ "$PROJECT_NAME" = "." ]; then
  PROJECT_DIR="$(pwd)"
  PROJECT_DISPLAY_NAME="$(basename "$PROJECT_DIR")"
elif [[ "$PROJECT_NAME" = /* ]]; then
  PROJECT_DIR="$PROJECT_NAME"
  PROJECT_DISPLAY_NAME="$(basename "$PROJECT_DIR")"
else
  PROJECT_DIR="$(pwd)/$PROJECT_NAME"
  PROJECT_DISPLAY_NAME="$PROJECT_NAME"
fi

echo -e "${BLUE}ℹ${NC} Initializing ${BOLD}${PROJECT_DISPLAY_NAME}${NC} at ${DIM}${PROJECT_DIR}${NC}\n"

# Create directory structure
echo -e "${YELLOW}→ Creating directory structure...${NC}"
mkdir -p "$PROJECT_DIR/.specify/templates"
mkdir -p "$PROJECT_DIR/.specify/tasks"
mkdir -p "$PROJECT_DIR/.agents/skills/sdd-planner"
mkdir -p "$PROJECT_DIR/.agents/skills/sdd-coder"
mkdir -p "$PROJECT_DIR/.agents/skills/sdd-verifier"
mkdir -p "$PROJECT_DIR/.cursor/rules"
mkdir -p "$PROJECT_DIR/.github"
mkdir -p "$PROJECT_DIR/src"

SKIPPED_COUNT=0

# Helper: safe_write <rel_path> << 'EOF' ... EOF
safe_write() {
  local rel_path="$1"
  local full_path="$PROJECT_DIR/$rel_path"
  if [ -f "$full_path" ] && [ "$FORCE" != "true" ]; then
    cat > /dev/null
    echo -e "  ${DIM}[SKIPPED]     $rel_path (already exists)${NC}"
    SKIPPED_COUNT=$((SKIPPED_COUNT + 1))
  else
    local existed="false"
    [ -f "$full_path" ] && existed="true"
    cat > "$full_path"
    if [ "$existed" = "true" ]; then
      echo -e "  ${YELLOW}[OVERWRITTEN]${NC} $rel_path"
    else
      echo -e "  ${GREEN}[CREATED]${NC}     $rel_path"
    fi
  fi
}

# Keep empty git folders safely
safe_write ".specify/tasks/.gitkeep" < /dev/null
safe_write "src/.gitkeep" < /dev/null

echo -e "${YELLOW}→ Generating templates, skills, and IDE adapters...${NC}"

safe_write ".specify/constitution.md" << EOF
# Core Constitution & Engineering Guidelines

1. NO VIBE CODING: Never jump straight to writing code. Always verify if a specification exists in \`.specify/tasks/\` first.
2. DETERMINISTIC OUTPUTS: Use explicit typings, data models, and schemas. Avoid unstructured string parsing.
3. QUALITY GATES: All code written must directly map to a predefined requirement in the task spec.
4. TECH STACK: ${TECH_STACK}
EOF

safe_write ".specify/templates/spec-template.md" << 'EOF'
# [SPEC-ID]: [Feature Title]

> **Status:** `Draft`  
> **Version:** `1.0.0`  
> **Author:** [AI Agent / Engineer]  
> **Date:** [YYYY-MM-DD]  
> **Approved-By:** `Pending`  
> **Approved-At:** `Pending`  
> **Approved-Hash:** `Pending`  
> **Upstream Spec Kit:** Compatible with Spec Kit v1.0+  
> **Target Path:** `src/...`

---

## 1. Overview & Objective

### 1.1 Problem Statement
*Mô tả ngắn gọn bối cảnh và vấn đề thực tế cần giải quyết.*

### 1.2 User Stories
- **As a** `[vai trò người dùng]`, **I want** `[hành động / chức năng]` **so that** `[giá trị mang lại]`.

### 1.3 Scope Boundaries (Ranh giới phạm vi)
- **In-Scope (Bắt buộc làm):**
  - [Liệt kê các module / chức năng cần xây dựng]
- **Out-of-Scope (Tuyệt đối không làm trong task này):**
  - [Liệt kê các chức năng chưa cần thiết để ngăn chặn AI Vibe Coding]

---

## 2. Data Models & Interface Contracts

### 2.1 Domain Models (TypeScript / Schemas)
```typescript
export interface EntityModel {
  id: string;          // UUID v4
  title: string;       // Non-empty string
  createdAt: string;   // ISO 8601 UTC
}
```

### 2.2 API / CLI / Component Contracts
- **Input / Signature:**
- **Output / Return Type:**
- **Failure Responses:**

### 2.3 Non-Functional Requirements (NFRs)
- **Performance Budget:** [e.g. latency < 200ms, bundle size impact < 5KB]
- **Security & Privacy:** [e.g. input sanitization, zero plain-text secrets, OWASP compliance]
- **Backward Compatibility & Migrations:** [e.g. non-breaking changes, migration steps]

---

## 3. Logic Flow & State Transitions

```mermaid
flowchart TD
    Start([Nhận yêu cầu]) --> Validate{Validate Schema}
    Validate -- Không hợp lệ --> ErrorHandler[Throw ValidationError]
    Validate -- Hợp lệ --> ExecuteLogic[Thực thi logic nghiệp vụ]
    ExecuteLogic --> SaveStorage[Ghi nhận vào Storage / State]
    SaveStorage --> ReturnResult([Trả về kết quả chuẩn hóa])
```

---

## 4. Edge Cases & Error Handling

- [ ] **Empty / Null Input**: Xử lý đầu vào rỗng.
- [ ] **Timeout / Network Failure**: Xử lý lỗi kết nối hoặc gián đoạn.
- [ ] **Duplicate / Idempotency**: Xử lý trường hợp thao tác lặp lại.

---

## 5. Acceptance Criteria (Tiêu chí nghiệm thu)

- [ ] **AC-1**: Dữ liệu đầu vào bắt buộc được validate qua schema tường minh.
- [ ] **AC-2**: Thực thi đúng luồng xử lý và trả về đúng hợp đồng đã cam kết.
- [ ] **AC-3**: Xử lý đầy đủ các trường hợp biên tại mục 4.
- [ ] **AC-4**: Không sử dụng `any`, tuân thủ 100% `constitution.md`.
- [ ] **AC-5**: Có unit test bao phủ luồng chính và ít nhất 2 trường hợp lỗi biên.

---

## 6. Change Log

| Version | Date | Author | Summary |
| :--- | :--- | :--- | :--- |
| `1.0.0` | `[YYYY-MM-DD]` | `[Author]` | Initial draft specification. |
EOF

safe_write ".agents/skills/sdd-planner/SKILL.md" << 'EOF'
---
name: sdd-planner
description: Skill to generate architecture and task specifications using Spec Kit with approval versioning and change management.
---
# SDD Planner Skill

## When to use
Trigger this skill when the user asks to plan a feature, design architecture, modify requirements on an existing spec, or create a task specification.

## Hard Guardrails
- **NEVER write or modify application code in `src/` during the planning phase.**
- **Do NOT assume ambiguous requirements.** Surface assumptions explicitly and ask clarifying questions before finalizing a spec.
- **CHANGE MANAGEMENT**: If modifying an already-approved spec, you MUST increment `Version`, record the change in `## Change Log`, reset `Status` to `In Review`, and set `Approved-Hash` to `Pending`.

## Workflow
1. **Read Constitution**: ALWAYS read `.specify/constitution.md` first to verify tech stack constraints, typing rules, and quality gates.
2. **Pre-flight Codebase Inspection & Blueprint**:
   - Inspect existing domain models, utilities, and libraries in the workspace to reuse existing contracts and prevent duplicate code.
   - Read `.specify/templates/spec-template.md` as the mandatory structural template.
3. **Socratic Clarifying Probing & Assumptions**:
   - Surface hidden assumptions immediately (e.g., auth mechanism, storage engine, validation library).
   - If the request is underspecified or architectural choices exist, perform **Socratic Clarifying Probing**: ask concise questions offering concrete options (e.g. `[Option A: ...]`, `[Option B: ...]`, `[Option C: ...]`) so the user can resolve ambiguity before drafting.
4. **Enforce Strict Scope Lock**:
   - Partition capabilities into **In-Scope** (explicitly required) and **Out-of-Scope** (explicitly excluded to prevent AI scope creep).
5. **Author Deterministic Contracts & NFRs**:
   - Define explicit Domain Models / Schemas (TypeScript interfaces, Zod/JSON schemas, error types).
   - Specify Non-Functional Requirements (NFRs: latency budgets, security/OWASP constraints, backward compatibility/migrations).
   - Map Logic Flows & State Transitions using Mermaid diagrams.
   - Enumerate Edge Cases (null/empty input, network timeout, idempotency, boundary limits).
   - Assign verifiable Acceptance Criteria IDs (`AC-1`, `AC-2`, etc.).
6. **Version & Save Specification**:
   - Set `Status: Draft` (or `In Review` for changes), `Version: 1.0.0` (or bumped semantic version), and `Approved-Hash: Pending`.
   - Save into `.specify/tasks/` with an incrementing numeric prefix and descriptive kebab-case name (e.g., `002-feature-name-spec.md`).
7. **Human Approval Gate & Status Board**:
   - Present a summary of the spec, instruct the user to approve it (e.g., by running `npx create-nexus-kit --approve .specify/tasks/<file>.md`) before `sdd-coder` is permitted to execute, and display the current **Spec Status Board** in your response (read MCP `nexus://board`, or run `nexus-kit board` / `npx create-nexus-kit board`, or render a Markdown table `ID | Ver | Status | Integrity | Criteria | Progress | Title` directly from `.specify/tasks/` if offline).

## Agent Handoff Protocol
- **Subagent Delegation (Exploration)**: When researching existing architecture or external docs, spawn or delegate to an exploration subagent (e.g. `researcher`) to explore the codebase without cluttering planning context.
- **Handoff to Coder**: Upon receiving human approval (`Status: Approved`), automatically provide the explicit command to invoke `sdd-coder` (e.g. `/sdd-coder`) to seamlessly advance to the implementation phase.
EOF

safe_write ".agents/skills/sdd-coder/SKILL.md" << 'EOF'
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
- **ZERO SCOPE CREEP**: Implement ONLY items explicitly defined in the spec's `In-Scope` section. Never touch unrelated files or perform unsolicited refactoring.
- **NO HALLUCINATED DEPENDENCIES**: Never install third-party packages not authorized in the spec or `.specify/constitution.md`.
- **BOUNDED SELF-HEALING & NO FAKE PASSES**: Never lower the quality bar to force tests to pass (never delete tests, comment out assertions, or replace checks with trivial assertions). Auto-remediation is bounded to a maximum of 3 iterations; if unresolved, halt and escalate.

## Workflow
1. **Verify Approval & Integrity Gate**:
   - Read the target specification in `.specify/tasks/` completely.
   - Verify `Status` is `Approved` or `In Progress`.
   - Run `npx create-nexus-kit --verify-spec .specify/tasks/<spec-file>.md` (or verify `Approved-Hash`) to confirm the spec is neither unapproved nor stale/modified since approval.
2. **Enforce Constitution & Contracts**: Read `.specify/constitution.md` to strictly honor tech stack, strict typing (no `any` or blind casts), and error handling standards.
3. **Mandatory TDD Red-Green-Refactor Loop**:
   - **Step 3.1: Red Phase (Test First)**:
     * Author automated unit/integration tests directly mapping each Acceptance Criterion (`AC-1`..`AC-N`) and edge case before touching `src/`.
     * Execute test runner and confirm tests fail as expected (`Red`) due to missing implementation.
   - **Step 3.2: Green Phase (Minimal Implementation)**:
     * Write clean, type-safe implementation code inside `src/` conforming strictly to the spec's Domain Models and Interface Contracts.
     * Run tests and confirm all pass with zero warnings (`Green`).
   - **Step 3.3: Refactor Phase (Hardening)**:
     * Clean up code, remove duplication, and handle documented Edge Cases explicitly (never leave empty `catch {}` blocks or unhandled promises).
4. **Bounded Self-Healing**:
   - If tests or linters fail during development, read the full error stack trace to diagnose the root cause.
   - Auto-repair the implementation (maximum 3 iterations).
   - If still failing after 3 attempts, halt immediately and present the diagnostic failure log to the user.
5. **Handover to Verifier & Status Board**: Invoke `sdd-verifier` to audit the implementation against all Acceptance Criteria before claiming task completion, and include the updated **Spec Status Board** in your chat report (via MCP `nexus://board`, CLI `nexus-kit board`, or Markdown fallback table from `.specify/tasks/`).

## Agent Handoff Protocol
- **Subagent Delegation (Isolated TDD)**: When executing extensive test suites or refactoring, delegate test execution to an isolated subagent or background task runner.
- **Handoff to Verifier**: Once the TDD Red-Green loop passes with zero warnings, conclude your turn by directly prompting invocation of `sdd-verifier` (e.g. `/sdd-verifier`) along with the live Spec Status Board.
EOF

safe_write ".agents/skills/sdd-verifier/SKILL.md" << 'EOF'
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
- **ANTI-FAKE TEST GATE**: Never accept tests with empty bodies, trivial assertions (e.g. `expect(true).toBe(true)`), commented-out checks, or over-mocking that circumvents real logic execution.
- **SCOPE INTEGRITY GATE**: Fail the verification if unstaged/staged git changes include files outside the spec's `Target Path` or unauthorized dependencies in `package.json`.

## Workflow
1. **Extract Spec Contract & Integrity**:
   - Read the target specification document in `.specify/tasks/`.
   - Verify `Approved-Hash` integrity has not drifted unexpectedly during implementation.
   - Extract all Acceptance Criteria (`AC-1`, `AC-2`...), `In-Scope` bounds, `Out-of-Scope` prohibitions, Non-Functional Requirements (NFRs), and `Edge Cases`.
2. **Git Diff Scope & Dependency Leak Check**:
   - Run `git status --porcelain` and `git diff --name-only` to verify all changed files are strictly within `Target Path` and `In-Scope`.
   - Inspect package manifests (e.g. `package.json`) to confirm zero unauthorized dependencies were added.
3. **Anti-Fake Test & Quality Audit**:
   - Inspect all written test files.
   - Verify each Acceptance Criterion has non-trivial, affirmative and negative assertions (no empty tests or bypassed checks).
4. **Build Traceability Matrix**:
   - Inspect files in `src/` and map every Acceptance Criterion to the exact file path and line range implementing it.
   - Verify code against `.specify/constitution.md`: explicit types (no `any`), structured validation, and robust error handling.
5. **Run Automated Gates**:
   - Execute project tests, type checks, linters, and `npx create-nexus-kit --doctor` directly in the terminal and observe full outputs.
6. **Finalize, Emit Verification Report & Status Board**:
   - Render a Traceability & Compliance table marking each AC as `[PASSED]` or `[FAILED]` with observed evidence.
   - Only if all checks pass: mark ACs as `- [x]` and update `Status` to `Completed`. Otherwise block completion and hand specific remediation items back to `sdd-coder`.
   - Always conclude your response by displaying the live **Spec Status Board** in chat: prefer MCP resource `nexus://board`, otherwise run `nexus-kit board` / `npx create-nexus-kit board`, or if offline/sandboxed render a Markdown table (`ID | Ver | Status | Integrity | Criteria | Progress | Title`) directly from `.specify/tasks/`.

## Agent Handoff Protocol
- **Remediation Handoff**: If any Acceptance Criteria or tests fail during verification, reject completion and immediately hand off a structured remediation checklist back to `sdd-coder` (e.g. `/sdd-coder`).
- **Completion Handoff**: When 100% of Acceptance Criteria pass, mark `Status: Completed`, render the final Spec Status Board, and signal task closure to the user and team.
EOF

safe_write "AGENTS.md" << 'EOF'
# AGENTS.md — Nexus Kit SDD Protocol

This workspace operates under **Nexus Kit** (Spec-Driven Development).

## Mandatory Rules
1. **NO VIBE CODING**: Never write or modify application code in `src/` without an approved specification in `.specify/tasks/`.
2. **Read Constitution First**: Always read `.specify/constitution.md` before planning or writing code.
3. **Execute the SDD Triad** (located in `.agents/skills/`):
   - **Planning**: Use `.agents/skills/sdd-planner/SKILL.md` and `.specify/templates/spec-template.md` to draft specs into `.specify/tasks/`. Wait for human approval before coding.
   - **Coding**: Use `.agents/skills/sdd-coder/SKILL.md` to implement strictly within the `In-Scope` bounds of the approved spec.
   - **Verification**: Use `.agents/skills/sdd-verifier/SKILL.md` to audit the implementation against all Acceptance Criteria.
4. **Show Spec Status Board**: At the end of every Planning, Coding, or Verification response, display the current **Spec Status Board** in chat (prefer MCP `nexus://board`, else run `nexus-kit board` / `npx create-nexus-kit board`, or render a Markdown table from `.specify/tasks/` if offline).
5. **Agent Handoff Protocol**: Fluid transitions between roles: Planner hands off to Coder upon approval (`/sdd-coder`), Coder hands off to Verifier upon green tests (`/sdd-verifier`), and Verifier hands remediation back to Coder on failure or closes the task on success.
EOF

safe_write "CLAUDE.md" << 'EOF'
# CLAUDE.md — Nexus Kit SDD Protocol

This project is governed by **Nexus Kit** (Spec-Driven Development).

## Mandatory Rules
1. **NO VIBE CODING**: Never write or modify code in `src/` without an approved specification in `.specify/tasks/`.
2. **Read Constitution First**: Always check `.specify/constitution.md` before planning or coding.
3. **Use SDD Skills** (located in `.agents/skills/`):
   - Planning a feature -> Follow `.agents/skills/sdd-planner/SKILL.md` and `.specify/templates/spec-template.md`.
   - Implementing a spec -> Follow `.agents/skills/sdd-coder/SKILL.md`.
   - Auditing implementation -> Follow `.agents/skills/sdd-verifier/SKILL.md`.
4. **Show Spec Status Board**: At the end of every Planning, Coding, or Verification response, display the current **Spec Status Board** in chat (prefer MCP `nexus://board`, else run `nexus-kit board` / `npx create-nexus-kit board`, or render a Markdown table from `.specify/tasks/` if offline).
5. **Agent Handoff Protocol**: Fluid transitions between roles: Planner hands off to Coder upon approval (`/sdd-coder`), Coder hands off to Verifier upon green tests (`/sdd-verifier`), and Verifier hands remediation back to Coder on failure or closes the task on success.
EOF

safe_write ".cursor/rules/nexus-kit.mdc" << 'EOF'
---
description: Enforce Nexus Kit Spec-Driven Development (SDD) Constitution and Skills workflow
globs:
alwaysApply: true
---

# Nexus Kit — Spec-Driven Development Rules

This repository uses **Nexus Kit**. You must enforce these rules on every interaction:

1. **NO VIBE CODING**: Do NOT write or edit application code in `src/` unless an approved specification exists in `.specify/tasks/`.
2. **READ CONSTITUTION**: Always read `.specify/constitution.md` first to verify tech stack constraints and coding standards.
3. **FOLLOW THE SDD TRIAD** (in `.agents/skills/`):
   - **Planning**: Load `.agents/skills/sdd-planner/SKILL.md` and `.specify/templates/spec-template.md`, clarify requirements, and save the spec into `.specify/tasks/`. Wait for human approval before coding.
   - **Coding**: Load `.agents/skills/sdd-coder/SKILL.md` and implement strictly within the `In-Scope` bounds of the approved spec.
   - **Verification**: Load `.agents/skills/sdd-verifier/SKILL.md` to audit the implementation against all Acceptance Criteria.
4. **SHOW SPEC STATUS BOARD**: At the end of every Planning, Coding, or Verification response, display the current **Spec Status Board** in chat (prefer MCP `nexus://board`, else run `nexus-kit board` / `npx create-nexus-kit board`, or render a Markdown table from `.specify/tasks/` if offline).
5. **AGENT HANDOFF PROTOCOL**: Support fluid handoffs: Planner transitions to Coder upon approval (`/sdd-coder`), Coder transitions to Verifier upon green tests (`/sdd-verifier`), and Verifier hands remediation back to Coder on failure or closes the task on success.
EOF

safe_write ".github/copilot-instructions.md" << 'EOF'
# GitHub Copilot Instructions — Nexus Kit

This repository follows **Spec-Driven Development (SDD)** powered by Nexus Kit.

## Mandatory Directives
- **No Spec, No Code**: Never generate or modify code in `src/` without verifying that an approved specification exists in `.specify/tasks/`.
- **Constitution First**: Always read `.specify/constitution.md` to respect project tech stack and type-safety guidelines.
- **Follow Skills**:
  - For planning/architecture: follow `.agents/skills/sdd-planner/SKILL.md` and use `.specify/templates/spec-template.md`.
  - For implementation: follow `.agents/skills/sdd-coder/SKILL.md` and stay strictly within `In-Scope` bounds.
  - For verification: follow `.agents/skills/sdd-verifier/SKILL.md` to audit against Acceptance Criteria.
- **Show Spec Status Board**: At the end of every Planning, Coding, or Verification response, display the current **Spec Status Board** in chat (prefer MCP `nexus://board`, else run `nexus-kit board` / `npx create-nexus-kit board`, or render a Markdown table from `.specify/tasks/` if offline).
- **Agent Handoff Protocol**: Fluid transitions between roles: Planner hands off to Coder upon approval (`/sdd-coder`), Coder hands off to Verifier upon green tests (`/sdd-verifier`), and Verifier hands remediation back to Coder on failure or closes the task on success.
EOF

safe_write ".windsurfrules" << 'EOF'
# Windsurf Cascade Rules — Nexus Kit SDD Protocol

This project is governed by **Nexus Kit** (Spec-Driven Development).

## Mandatory Directives
1. **NO VIBE CODING**: Never write or modify application code in `src/` without an approved specification in `.specify/tasks/`.
2. **Read Constitution First**: Always consult `.specify/constitution.md` before planning or coding to verify tech stack constraints and quality gates.
3. **Execute the SDD Triad** (located in `.agents/skills/`):
   - **Planning**: Load `.agents/skills/sdd-planner/SKILL.md` and `.specify/templates/spec-template.md`. Draft specifications into `.specify/tasks/` and wait for human approval before coding.
   - **Coding**: Load `.agents/skills/sdd-coder/SKILL.md` and implement strictly within `In-Scope` bounds of approved specs.
   - **Verification**: Load `.agents/skills/sdd-verifier/SKILL.md` to audit implementation against all Acceptance Criteria.
4. **Show Spec Status Board**: At the end of every Planning, Coding, or Verification response, display the current **Spec Status Board** in chat (prefer MCP `nexus://board`, else run `nexus-kit board` / `npx create-nexus-kit board`, or render a Markdown table from `.specify/tasks/` if offline).
5. **Agent Handoff Protocol**: Fluid transitions between roles: Planner hands off to Coder upon approval (`/sdd-coder`), Coder hands off to Verifier upon green tests (`/sdd-verifier`), and Verifier hands remediation back to Coder on failure or closes the task on success.
EOF

safe_write ".clinerules" << 'EOF'
# Cline Rules — Nexus Kit SDD Protocol

This repository adheres to **Nexus Kit** (Spec-Driven Development).

## Mandatory Rules
1. **NO VIBE CODING**: Never write or modify application code in `src/` without an approved specification in `.specify/tasks/`.
2. **Read Constitution First**: Check `.specify/constitution.md` before writing any code to ensure compliance with the tech stack and typing rules.
3. **SDD Workflow** (located in `.agents/skills/`):
   - **sdd-planner**: When asked to create or modify a feature, use `.agents/skills/sdd-planner/SKILL.md` and `.specify/templates/spec-template.md`. Save to `.specify/tasks/` and require human approval (`--approve`).
   - **sdd-coder**: Follow `.agents/skills/sdd-coder/SKILL.md` only after verifying approval with `nexus-kit --verify-spec <spec-path>`.
   - **sdd-verifier**: Follow `.agents/skills/sdd-verifier/SKILL.md` to audit Acceptance Criteria before completing the task.
4. **Show Spec Status Board**: At the end of every Planning, Coding, or Verification response, display the current **Spec Status Board** in chat (prefer MCP `nexus://board`, else run `nexus-kit board` / `npx create-nexus-kit board`, or render a Markdown table from `.specify/tasks/` if offline).
5. **Agent Handoff Protocol**: Fluid transitions between roles: Planner hands off to Coder upon approval (`/sdd-coder`), Coder hands off to Verifier upon green tests (`/sdd-verifier`), and Verifier hands remediation back to Coder on failure or closes the task on success.
EOF

if [ "$WITH_HOOKS" = "true" ]; then
  if [ ! -d "$PROJECT_DIR/.git" ]; then
    if command -v git >/dev/null 2>&1; then
      git -C "$PROJECT_DIR" init >/dev/null 2>&1 || true
    fi
  fi
  if [ -d "$PROJECT_DIR/.git" ]; then
    mkdir -p "$PROJECT_DIR/.git/hooks"
    safe_write ".git/hooks/pre-commit" << 'EOF'
#!/bin/sh
# Nexus Kit Git Hard Gate — Pre-commit Hook (Active Spec Lease + Linear Glob + Base-Ref Anti-Reopen)
# Prevents unapproved vibe coding, policy weakening, and spec re-opening in guarded source directories

if ! command -v node >/dev/null 2>&1; then
  printf "\033[1;31m[NEXUS-KIT HARD GATE ERROR]\033[0m node is required to verify specification integrity.\n"
  exit 1
fi

node -e '
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { execFileSync } = require("child_process");

const IS_CI_OS = process.platform === "darwin" || process.platform === "win32";
const DEFAULT_GUARDED = ["src/", "lib/", "create-nexus-kit/lib/", "create-nexus-kit/bin/"];

function tokenizeGlob(pattern) {
  const tokens = [];
  let i = 0;
  while (i < pattern.length) {
    if (pattern[i] === "*") {
      if (pattern[i + 1] === "*") {
        if (pattern[i + 2] === "/") {
          if (!tokens.length || tokens[tokens.length - 1].type !== "GLOBSTAR_DIR") tokens.push({ type: "GLOBSTAR_DIR" });
          i += 3;
        } else {
          if (!tokens.length || tokens[tokens.length - 1].type !== "GLOBSTAR") tokens.push({ type: "GLOBSTAR" });
          i += 2;
        }
      } else {
        if (!tokens.length || tokens[tokens.length - 1].type !== "STAR") tokens.push({ type: "STAR" });
        i += 1;
      }
    } else {
      tokens.push({ type: "CHAR", ch: pattern[i] });
      i += 1;
    }
  }
  return tokens;
}

function matchGlobLinear(str, pattern) {
  const tokens = tokenizeGlob(pattern);
  const n = str.length;
  let dp = new Uint8Array(n + 1);
  dp[0] = 1;
  for (let t = 0; t < tokens.length; t++) {
    const tok = tokens[t];
    const next = new Uint8Array(n + 1);
    if (tok.type === "CHAR") {
      for (let j = 0; j < n; j++) { if (dp[j] && str[j] === tok.ch) next[j + 1] = 1; }
    } else if (tok.type === "STAR") {
      let active = false;
      for (let j = 0; j <= n; j++) {
        if (dp[j]) active = true;
        if (active) next[j] = 1;
        if (j < n && str[j] === "/") active = false;
      }
    } else if (tok.type === "GLOBSTAR") {
      let active = false;
      for (let j = 0; j <= n; j++) { if (dp[j]) active = true; if (active) next[j] = 1; }
    } else if (tok.type === "GLOBSTAR_DIR") {
      let active = false;
      for (let j = 0; j <= n; j++) {
        if (dp[j]) { next[j] = 1; active = true; }
        if (active && j < n && str[j] === "/") next[j + 1] = 1;
      }
    }
    dp = next;
  }
  return dp[n] === 1;
}

function matchesPattern(filePath, pattern) {
  let normFile = filePath.replace(/\\/g, "/").replace(/^(\.\/)+/, "").replace(/\/+/g, "/");
  let normPattern = pattern.trim().replace(/^[\x60\x27"]+|[\x60\x27"]+$/g, "").trim().replace(/\\/g, "/").replace(/^(\.\/)+/, "").replace(/\/+/g, "/");
  if (!normFile || !normPattern) return false;
  if (IS_CI_OS) { normFile = normFile.toLowerCase(); normPattern = normPattern.toLowerCase(); }
  if (normPattern === "..." || normPattern === "**") return true;
  if (normPattern === "*") return normFile.indexOf("/") === -1;
  if (normPattern.endsWith("/...")) {
    const prefix = normPattern.slice(0, -4);
    return normFile === prefix || normFile.startsWith(prefix + "/");
  }
  if (normPattern.indexOf("*") !== -1) return matchGlobLinear(normFile, normPattern);
  if (normPattern.endsWith("/")) return normFile.startsWith(normPattern);
  return normFile === normPattern || normFile.startsWith(normPattern + "/");
}

function isPathCovered(filePath, pattern) {
  return matchesPattern(filePath, pattern);
}

function gitShowSafe(refSpec) {
  try {
    return execFileSync("git", ["-c", "core.quotepath=false", "show", refSpec], { encoding: "utf8", stdio: ["pipe", "pipe", "ignore"] });
  } catch (e) {
    return null;
  }
}

function parseGuardedFromRaw(rawCfg, rawConst) {
  if (rawCfg) {
    try {
      const cfg = JSON.parse(rawCfg);
      if (Array.isArray(cfg.guardedPaths) && cfg.guardedPaths.length > 0) {
        return cfg.guardedPaths.filter(function(p) { return typeof p === "string" && p.trim(); }).map(function(p) { return p.trim(); });
      }
    } catch (e) {}
  }
  if (rawConst) {
    const m = rawConst.match(/\*?\*?GUARDED\s+PATHS\*?\*?\s*:\s*\*?\*?\s*(.+)$/im);
    if (m && m[1]) {
      const parts = m[1].split(",").map(function(p) { return p.trim().replace(/^[\x60\x27"]+|[\x60\x27"]+$/g, "").trim(); }).filter(Boolean);
      if (parts.length > 0) return parts;
    }
  }
  return null;
}

function loadTrustedGuardedPaths(rootDir) {
  const headCfg = gitShowSafe("HEAD:.specify/config.json");
  const headConst = gitShowSafe("HEAD:.specify/constitution.md");
  const headPaths = parseGuardedFromRaw(headCfg, headConst);

  const stagedCfg = gitShowSafe(":.specify/config.json");
  const stagedConst = gitShowSafe(":.specify/constitution.md");
  const diskCfgPath = path.join(rootDir, ".specify", "config.json");
  const diskConstPath = path.join(rootDir, ".specify", "constitution.md");
  const diskCfg = stagedCfg !== null ? stagedCfg : (fs.existsSync(diskCfgPath) ? fs.readFileSync(diskCfgPath, "utf8") : null);
  const diskConst = stagedConst !== null ? stagedConst : (fs.existsSync(diskConstPath) ? fs.readFileSync(diskConstPath, "utf8") : null);
  const diskPaths = parseGuardedFromRaw(diskCfg, diskConst);

  const trustedBase = headPaths || DEFAULT_GUARDED;
  const merged = trustedBase.concat(diskPaths || []);
  return {
    guardedPaths: Array.from(new Set(merged)),
    explicitHeadPaths: headPaths,
    effectiveStagedPaths: diskPaths || DEFAULT_GUARDED
  };
}

function hasStagedPolicyWeakened(explicitHeadPaths, effectiveStagedPaths) {
  if (explicitHeadPaths && explicitHeadPaths.length > 0) {
    return explicitHeadPaths.some(function(hp) {
      if (effectiveStagedPaths.indexOf(hp) !== -1) return false;
      const probe = hp.endsWith("/")
        ? hp + "__nexus_probe__.js"
        : hp.replace(/\*\*/g, "a/b").replace(/\*/g, "x").replace(/\?/g, "x");
      return !effectiveStagedPaths.some(function(sp) { return matchesPattern(probe, sp); });
    });
  }
  try {
    const lsAllZ = execFileSync("git", ["-c", "core.quotepath=false", "ls-tree", "-r", "--name-only", "-z", "HEAD"], { encoding: "utf8", stdio: ["pipe", "pipe", "ignore"] });
    const headFiles = lsAllZ.split("\0").map(function(f) { return f.replace(/\\/g, "/"); }).filter(Boolean);
    for (const hf of headFiles) {
      const wasGuarded = DEFAULT_GUARDED.some(function(dp) { return matchesPattern(hf, dp); });
      const stillGuarded = effectiveStagedPaths.some(function(sp) { return matchesPattern(hf, sp); });
      if (wasGuarded && !stillGuarded) return true;
    }
  } catch (e) {}
  return false;
}

function parseMeta(content) {
  const meta = {};
  const counts = { status: 0, "approved-hash": 0 };
  let inHeader = true;
  let seenMeta = false;
  for (const line of content.replace(/\r\n/g, "\n").split("\n")) {
    const trimmed = line.trim();
    const match = line.match(/^>\s*\*\*([^:]+):\*\*\s*(.+)$/);
    if (match) {
      const key = match[1].trim();
      const low = key.toLowerCase();
      if (low === "status" || low === "approved-hash") counts[low]++;
      if (inHeader) {
        seenMeta = true;
        if (!(key in meta)) {
          let val = match[2].trim();
          if (val.startsWith("\x60") && val.endsWith("\x60") && val.length >= 2 && val.slice(1, -1).indexOf("\x60") === -1) {
            val = val.slice(1, -1).trim();
          }
          meta[key] = val;
        }
      }
      continue;
    }
    if ((seenMeta && trimmed === "---") || /^##\s+/.test(trimmed)) inHeader = false;
  }
  if (counts.status > 1 || counts["approved-hash"] > 1) meta.__dupProtected = true;
  return meta;
}

function computeHash(content) {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const filtered = lines.filter(function(line) {
    return !/^>\s*\*\*(?:Status|Approved-By|Approved-At|Approved-Hash):\*\*/i.test(line);
  });
  const canonical = filtered.join("\n").replace(/^(\s*[-*]\s*)\[[xX]\]/gm, "$1[ ]").trim();
  const digest = crypto.createHash("sha256").update(canonical, "utf8").digest("hex");
  return "sha256:" + digest;
}

let allStagedFiles = [];
try {
  const rawZ = execFileSync("git", ["-c", "core.quotepath=false", "diff", "--cached", "--name-only", "-z", "--diff-filter=ACMR"], { encoding: "utf8", stdio: ["pipe", "pipe", "ignore"] });
  allStagedFiles = rawZ.split("\0").map(function(f) { return f.replace(/\\/g, "/"); }).filter(Boolean);
} catch (e) {}

if (allStagedFiles.length === 0) {
  process.exit(0);
}

const policyInfo = loadTrustedGuardedPaths(process.cwd());
const guardedPaths = policyInfo.guardedPaths;
const stagedSpecFiles = allStagedFiles.filter(function(f) { return f.startsWith(".specify/tasks/"); });
const stagedSpecSet = new Set(stagedSpecFiles);

const headMetaByPath = {};
const closedHeadHashes = new Set();
try {
  const lsZ = execFileSync("git", ["-c", "core.quotepath=false", "ls-tree", "-r", "--name-only", "-z", "HEAD", "--", ".specify/tasks/"], { encoding: "utf8", stdio: ["pipe", "pipe", "ignore"] });
  lsZ.split("\0").filter(Boolean).forEach(function(relSpec) {
    const rawH = gitShowSafe("HEAD:" + relSpec);
    if (!rawH) return;
    const hMeta = parseMeta(rawH);
    headMetaByPath[relSpec] = hMeta;
    const hStatus = hMeta["Status"];
    const hHash = hMeta["Approved-Hash"] || "";
    if ((hStatus === "Completed" || hStatus === "Superseded") && hHash && hHash !== "Pending") {
      closedHeadHashes.add(hHash);
    }
  });
} catch (e) {}

for (const relSpec of stagedSpecFiles) {
  const stagedRaw = gitShowSafe(":" + relSpec);
  if (!stagedRaw) continue;
  const sMeta = parseMeta(stagedRaw);
  const sStatus = sMeta["Status"];
  const sHash = sMeta["Approved-Hash"] || "";
  const hMeta = headMetaByPath[relSpec] || null;
  const headWasClosed = hMeta && (hMeta["Status"] === "Completed" || hMeta["Status"] === "Superseded");
  const sameHashAsHead = hMeta && hMeta["Approved-Hash"] && sHash && hMeta["Approved-Hash"] === sHash;
  const clonedClosed = Boolean(sHash && sHash !== "Pending" && closedHeadHashes.has(sHash) && !(headWasClosed && sameHashAsHead));

  if (sMeta.__dupProtected) {
    console.error("\x1b[1;31m[NEXUS-KIT HARD GATE VIOLATION]\x1b[0m");
    console.error("  Commit blocked: Duplicate Status/Approved-Hash headers detected in staged spec " + relSpec);
    process.exit(1);
  }
  if (clonedClosed && (sStatus === "Completed" || sStatus === "Approved" || sStatus === "In Progress")) {
    console.error("\x1b[1;31m[NEXUS-KIT HARD GATE VIOLATION]\x1b[0m");
    console.error("  Commit blocked: Staged spec " + relSpec + " clones Approved-Hash from an already-closed spec in HEAD!");
    process.exit(1);
  }
  if (headWasClosed && sameHashAsHead && sStatus !== hMeta["Status"]) {
    console.error("\x1b[1;31m[NEXUS-KIT HARD GATE VIOLATION]\x1b[0m");
    console.error("  Commit blocked: Staged spec " + relSpec + " illegally alters Status from " + hMeta["Status"] + " to " + sStatus + " while retaining old Approved-Hash!");
    process.exit(1);
  }
}

const stagedPolicyFiles = allStagedFiles.filter(function(f) {
  const low = f.toLowerCase();
  return low === ".specify/config.json" || low === ".specify/constitution.md";
});
if (stagedPolicyFiles.length > 0 && hasStagedPolicyWeakened(policyInfo.explicitHeadPaths, policyInfo.effectiveStagedPaths)) {
  const tasksDirCheck = path.join(process.cwd(), ".specify", "tasks");
  let policyCovered = false;
  if (fs.existsSync(tasksDirCheck)) {
    const sFiles = fs.readdirSync(tasksDirCheck).filter(function(f) { return f.endsWith("-spec.md") || f.endsWith(".spec.md"); });
    for (const sf of sFiles) {
      const sRaw = fs.readFileSync(path.join(tasksDirCheck, sf), "utf8");
      const sm = parseMeta(sRaw);
      const st = sm["Status"];
      const sh = sm["Approved-Hash"] || "";
      if (sm.__dupProtected || !sh || sh !== computeHash(sRaw)) continue;
      const sRel = ".specify/tasks/" + sf;
      const hm = headMetaByPath[sRel] || null;
      const hClosed = hm && (hm["Status"] === "Completed" || hm["Status"] === "Superseded");
      const sameH = hm && hm["Approved-Hash"] && sh && hm["Approved-Hash"] === sh;
      if ((hClosed && sameH) || (closedHeadHashes.has(sh) && !(hClosed && sameH))) continue;
      const isValidLease = st === "Approved" || st === "In Progress" || (st === "Completed" && stagedSpecSet.has(sRel));
      if (!isValidLease) continue;
      const tm = sm["Target Path"] || sm["Target-Path"] || "";
      const pats = tm.split(",").map(function(p) { return p.trim().replace(/^[\x60]|[\x60]$/g, ""); }).filter(Boolean);
      if (stagedPolicyFiles.every(function(pf) { return pats.some(function(p) { return isPathCovered(pf, p); }); })) {
        policyCovered = true;
        break;
      }
    }
  }
  if (!policyCovered) {
    console.error("\x1b[1;31m[NEXUS-KIT HARD GATE VIOLATION]\x1b[0m");
    console.error("  Commit blocked: Staged policy change weakens guardedPaths without an approved specification covering " + stagedPolicyFiles.join(", "));
    process.exit(1);
  }
}

const stagedGuardedFiles = allStagedFiles.filter(function(f) {
  const low = f.toLowerCase();
  if (low.startsWith(".specify/") || low.startsWith(".agents/") || low.startsWith(".claude/") || low.startsWith(".cursor/")) return false;
  return guardedPaths.some(function(gp) { return matchesPattern(f, gp); });
});

if (stagedGuardedFiles.length === 0) {
  process.exit(0);
}

const tasksDir = path.join(process.cwd(), ".specify", "tasks");
if (!fs.existsSync(tasksDir)) {
  console.error("\x1b[1;31m[NEXUS-KIT HARD GATE VIOLATION]\x1b[0m");
  console.error("  Commit blocked: Staged changes in guarded paths without a .specify/tasks/ directory!");
  console.error("  Rule: NO VIBE CODING - Always plan and approve a specification first.\n");
  process.exit(1);
}

const specFiles = fs.readdirSync(tasksDir).filter(function(f) { return f.endsWith("-spec.md") || f.endsWith(".spec.md"); });
if (specFiles.length === 0) {
  console.error("\x1b[1;31m[NEXUS-KIT HARD GATE VIOLATION]\x1b[0m");
  console.error("  Commit blocked: Staged changes in guarded paths with zero specifications in .specify/tasks/!");
  console.error("  Rule: NO VIBE CODING - Run sdd-planner and approve a spec first.\n");
  process.exit(1);
}

let validActiveSpecs = 0;
let driftedSpecs = 0;
let reopenedSpecs = 0;
const activeTargetPaths = [];

for (const file of specFiles) {
  const relSpec = ".specify/tasks/" + file;
  const full = path.join(tasksDir, file);
  const raw = fs.readFileSync(full, "utf8");
  const meta = parseMeta(raw);
  const status = meta["Status"];
  const stampedHash = meta["Approved-Hash"] || "";

  if (meta.__dupProtected) {
    driftedSpecs++;
    console.warn("\x1b[33m[WARN]\x1b[0m Spec " + file + " contains duplicate Status/Approved-Hash metadata headers!");
    continue;
  }

  if (status === "Superseded") {
    continue;
  }

  const isStagedSpec = stagedSpecSet.has(relSpec);
  const needsHeadCheck = isStagedSpec || status === "Approved" || status === "In Progress";
  const headMeta = headMetaByPath[relSpec] || null;
  const headWasClosed = headMeta && (headMeta["Status"] === "Completed" || headMeta["Status"] === "Superseded");
  const sameHashAsHead = headMeta && headMeta["Approved-Hash"] && stampedHash && headMeta["Approved-Hash"] === stampedHash;
  const clonedClosed = Boolean(stampedHash && stampedHash !== "Pending" && closedHeadHashes.has(stampedHash) && !(headWasClosed && sameHashAsHead));

  if (clonedClosed && (status === "Completed" || status === "Approved" || status === "In Progress")) {
    reopenedSpecs++;
    console.warn("\x1b[33m[WARN]\x1b[0m Spec " + file + " clones Approved-Hash from an already-closed spec in HEAD!");
    continue;
  }

  if (needsHeadCheck && headWasClosed && sameHashAsHead && (status === "Completed" || status === "Approved" || status === "In Progress")) {
    reopenedSpecs++;
    console.warn("\x1b[33m[WARN]\x1b[0m Spec " + file + " was already " + headMeta["Status"] + " in HEAD; no-op touch or status downgrade is prohibited!");
    continue;
  }

  const isActiveStatus = status === "Approved" || status === "In Progress";
  const isClosingCompleted = status === "Completed" && isStagedSpec;

  if (isActiveStatus || isClosingCompleted) {
    const liveHash = computeHash(raw);
    if (stampedHash && stampedHash === liveHash) {
      validActiveSpecs++;
      const targetMeta = meta["Target Path"] || meta["Target-Path"] || "";
      if (targetMeta) {
        const parts = targetMeta.split(",").map(function(p) { return p.trim().replace(/^[\x60]|[\x60]$/g, ""); }).filter(Boolean);
        for (const part of parts) {
          activeTargetPaths.push({ specFile: file, pattern: part });
        }
      }
    } else {
      driftedSpecs++;
      console.warn("\x1b[33m[WARN]\x1b[0m Spec " + file + " is marked " + status + " but Approved-Hash does not match content (tampered/drifted)!");
    }
  }
}

if (driftedSpecs > 0) {
  console.error("\x1b[1;31m[NEXUS-KIT HARD GATE VIOLATION]\x1b[0m");
  console.error("  Commit blocked: " + driftedSpecs + " specification(s) in .specify/tasks/ have been modified after approval (drift detected)!");
  console.error("  Rule: Requirement drift must be re-reviewed and re-stamped using \"nexus-kit --approve <spec-file>\".\n");
  process.exit(1);
}

if (reopenedSpecs > 0) {
  console.error("\x1b[1;31m[NEXUS-KIT HARD GATE VIOLATION]\x1b[0m");
  console.error("  Commit blocked: Attempted to reuse/reopen/clone an already-Completed spec from HEAD without a new spec or version re-approval!");
  process.exit(1);
}

if (validActiveSpecs === 0) {
  console.error("\x1b[1;31m[NEXUS-KIT HARD GATE VIOLATION]\x1b[0m");
  console.error("  Commit blocked: Staged changes in guarded paths, but NO Active Spec Lease (Approved / In Progress / closing Completed spec) found!");
  console.error("  Hint: Historical Completed specs have CLOSED write leases. Create/approve a spec via \"nexus-kit --approve .specify/tasks/<spec-file>.md\".\n");
  process.exit(1);
}

const uncoveredFiles = stagedGuardedFiles.filter(function(f) {
  return !activeTargetPaths.some(function(t) { return isPathCovered(f, t.pattern); });
});

if (uncoveredFiles.length > 0) {
  console.error("\x1b[1;31m[NEXUS-KIT HARD GATE VIOLATION]\x1b[0m");
  console.error("  Commit blocked: The following staged file(s) are NOT covered by any approved specification Target Path:");
  uncoveredFiles.forEach(function(f) { console.error("    - " + f); });
  console.error("  Active Spec Lease Target Paths:");
  if (activeTargetPaths.length === 0) {
    console.error("    (No Target Path defined in active specs)");
  } else {
    activeTargetPaths.forEach(function(t) { console.error("    - [" + t.specFile + "] -> " + t.pattern); });
  }
  console.error("  Rule: NO VIBE CODING - Every code change in guarded paths must be scoped within an active approved spec.\n");
  process.exit(1);
}

console.log("\x1b[32m✔ [NEXUS-KIT HARD GATE]\x1b[0m Verified " + stagedGuardedFiles.length + " staged file(s) across " + validActiveSpecs + " approved spec(s). Commit allowed.");
process.exit(0);
'
EOF
    chmod +x "$PROJECT_DIR/.git/hooks/pre-commit" 2>/dev/null || true
  fi
fi

if [ "$WITH_AGENT_HOOKS" = "true" ]; then
  mkdir -p "$PROJECT_DIR/.agents" "$PROJECT_DIR/.claude" "$PROJECT_DIR/.cursor"
  safe_write ".agents/hooks.json" << 'EOF'
{
  "nexus-kit-sdd-gate": {
    "PreToolUse": [
      {
        "matcher": "write_file|edit_file|replace_file_content|multi_replace_file_content|write_to_file|delete_file|move_file|run_command",
        "hooks": [
          {
            "type": "command",
            "command": "nexus-kit hook-gate --harness antigravity --event PreToolUse",
            "timeout": 10
          }
        ]
      }
    ],
    "Stop": [
      {
        "type": "command",
        "command": "nexus-kit hook-gate --harness antigravity --event Stop",
        "timeout": 10
      }
    ]
  }
}
EOF
  safe_write ".claude/settings.json" << 'EOF'
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Edit|Write|MultiEdit|NotebookEdit|Bash",
        "hooks": [
          {
            "type": "command",
            "command": "nexus-kit hook-gate --harness claude --event PreToolUse"
          }
        ]
      }
    ],
    "Stop": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "nexus-kit hook-gate --harness claude --event Stop"
          }
        ]
      }
    ]
  }
}
EOF
  safe_write ".cursor/hooks.json" << 'EOF'
{
  "version": 1,
  "hooks": {
    "preToolUse": [
      {
        "command": "nexus-kit hook-gate --harness cursor --event PreToolUse",
        "failClosed": true
      }
    ],
    "beforeShellExecution": [
      {
        "command": "nexus-kit hook-gate --harness cursor --event PreToolUse",
        "failClosed": true
      }
    ],
    "stop": [
      {
        "command": "nexus-kit hook-gate --harness cursor --event Stop"
      }
    ]
  }
}
EOF
fi

{
  printf '# %s\n' "$PROJECT_DISPLAY_NAME"
  cat << 'EOF'

Powered by **Nexus Kit** (Spec Kit + Agent Skills) for deterministic, spec-driven AI engineering.

## Getting Started (4-Step Workflow)

### 1. Configure Your Tech Stack
Update line 4 in `.specify/constitution.md` (e.g., `TypeScript 5, Node.js 20, Vitest`):
```bash
npx create-nexus-kit@latest --doctor
```

### 2. Plan a Feature (`sdd-planner`)
Open your AI IDE (Antigravity, Claude Code, Cursor, or GitHub Copilot) and prompt:
> *"Plan a feature for user authentication with JWT. Do not write code yet."*

The agent reads `.specify/constitution.md`, clarifies ambiguities, and saves `.specify/tasks/001-jwt-auth-spec.md` (`Status: Draft`).

### 3. Review & Approve the Spec (`--approve`)
Review the generated spec, then lock and stamp its SHA-256 hash:
```bash
npx create-nexus-kit@latest --approve .specify/tasks/001-jwt-auth-spec.md
```
*(Tip: If you installed `npm i -g create-nexus-kit`, you can use the short alias `nexus-kit --approve ...`)*

### 4. Implement & Verify (`sdd-coder` + `sdd-verifier`)
Prompt your AI agent:
> *"Implement the approved spec `.specify/tasks/001-jwt-auth-spec.md`."*

- `sdd-coder` verifies `--verify-spec` before writing modular code and tests in `src/`.
- `sdd-verifier` audits Acceptance Criteria, marks them `[x]`, and runs `--doctor`.

### Changing Requirements Mid-Flight (Change Management)
If requirements change after approval: prompt the agent to bump `Version` in the spec, log the change in `## Change Log`, reset `Status` to `In Review`, and re-run `--approve` before coding.

### Runtime Agent Hooks & Guarded Paths
Enforce Active Spec Lease in real time before AI tools edit code (Antigravity, Claude Code, Cursor):
```bash
npx create-nexus-kit@latest init-agent-hooks
npx create-nexus-kit@latest guard --base origin/main
```
- Configure custom source roots via `.specify/config.json` (`{"guardedPaths": ["src/**", "app/**"]}`) or `GUARDED PATHS:` in `.specify/constitution.md`.
- Runtime hooks execute `nexus-kit hook-gate` locally (<50ms offline) to block un-leased edits, policy tampering, and `--no-verify` / `--approve` bypasses.

## Repository Layout
- **`.specify/`**: `constitution.md`, `templates/spec-template.md`, and `tasks/*.md`.
- **`.agents/skills/`**: `sdd-planner`, `sdd-coder`, and `sdd-verifier`.
- **`AGENTS.md`, `CLAUDE.md`, `.cursor/rules/`, `.github/copilot-instructions.md`**: Automatic IDE rule adapters.
- **`src/`**: Application source code.
EOF
} | safe_write "README.md"

safe_write ".gitignore" << 'EOF'
# OS
.DS_Store
Thumbs.db

# Dependencies & Build artifacts
node_modules/
dist/
build/

# Environment files
.env
.env*.local

# Logs
*.log
EOF

if [ "$SKIPPED_COUNT" -gt 0 ]; then
  echo -e "\n${YELLOW}ℹ Skipped ${SKIPPED_COUNT} existing file(s) to protect your data.${NC}"
  echo -e "  ${DIM}Pass --force if you intentionally want to overwrite existing files.${NC}"
fi

echo -e "\n${GREEN}${BOLD}✔ Success! Nexus Kit scaffolding completed.${NC}\n"
echo -e "${BOLD}Next steps:${NC}"
if [ "$PROJECT_NAME" != "." ]; then
  echo -e "  1. ${CYAN}cd ${PROJECT_NAME}${NC}"
fi
echo -e "  2. Open the project in your AI editor (Antigravity, Claude Code, Cursor, Windsurf, Cline, GitHub Copilot)"
echo -e "  3. Update technology guidelines in ${CYAN}.specify/constitution.md${NC}"
echo -e "  4. Plan via ${YELLOW}sdd-planner${NC}, build via ${YELLOW}sdd-coder${NC}, and audit via ${YELLOW}sdd-verifier${NC}\n"
