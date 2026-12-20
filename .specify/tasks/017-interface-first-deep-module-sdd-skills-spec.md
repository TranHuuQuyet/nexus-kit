# SPEC-017: Interface-First, Deep-Module & Verified-Execution SDD Skills Upgrade

> **Status:** `Completed`  
> **Version:** `1.0.0`  
> **Author:** `sdd-planner`  
> **Date:** 2026-12-20  
> **Approved-By:** `quyettranhuu`  
> **Approved-At:** `2026-12-20T04:38:13.544Z`  
> **Approved-Hash:** `sha256:b02ecff1ef82b23cbe172f3005175c2f75bbe263d818ef6fdf57f6015a93dffc`  
> **Upstream Spec Kit:** Compatible with Spec Kit v1.0+  
> **Target Path:** `.specify/templates/spec-template.md`, `.agents/skills/sdd-planner/SKILL.md`, `.agents/skills/sdd-coder/SKILL.md`, `.agents/skills/sdd-verifier/SKILL.md`, `create-nexus-kit/lib/templates.js`, `create-nexus-kit/install.sh`, `dist/agensi/nexus-kit/SKILL.md`, `dist/agensi/nexus-kit/assets/spec-template.md`, `create-nexus-kit/tests/skills.test.js`

---

## 1. Overview & Clarified Decisions

### 1.1 Problem Statement
`nexus-kit v2.6.1` already enforces file write boundaries mechanically via Active Spec Leases, Runtime Hooks, Pre-Commit, and CI. However, AI agents can still produce low-quality code within an approved spec in four recurring ways:
1. Guessing ambiguous requirements and writing bloated specs without clarifying intent first.
2. Writing long prose that diverges from actual exported function/type signatures ("saying one thing, coding another").
3. Skipping real Red-Green verification or over-mocking tests so tests pass while real execution fails.
4. Fragmenting cohesive logic into many tiny shallow wrapper files instead of a few deep modules.

### 1.2 Clarified Decisions (Resolved with Maintainer)
| Axis | Agreed Decision |
| :--- | :--- |
| **Enforcement Layer** | Solve cleanly in the **Skills Triad (`sdd-planner`, `sdd-coder`, `sdd-verifier`) + `spec-template.md`** with full template/installer parity. Do **NOT** add fragile CLI heuristics (`mtimeMs`, regex assertion sniffers, `Max-New-Files`, `Locked-Interface` hash bloat). |
| **Module Sprawl Control** | Leverage existing `Target Path` Active Spec Lease by instructing `sdd-planner` to declare **explicit file paths** (1–3 deep modules) rather than broad globs (`src/**`) unless justified. |
| **Core Design Model** | **Human designs the public interface & module boundaries; AI implements the internals** and proves real execution via boundary-first TDD (`Red -> Green`). |
| **Backward Compatibility** | Zero breaking changes to `--doctor`, existing 16 specs, or existing 90 tests. Preserve all required template markers and skill chain references. |

### 1.3 Scope Boundaries
- **In-Scope:**
  1. Tighten `.specify/templates/spec-template.md` into a concise, contract-first template emphasizing `Clarified Decisions`, `Public Interface & Deep Module Map`, `Scope Boundaries`, `NFRs`, `Edge Cases`, `Acceptance Criteria`, and `Change Log`.
  2. Upgrade `.agents/skills/sdd-planner/SKILL.md` with **Adaptive Socratic Probing** (inspect codebase first; do not draft spec on turn 1 when ambiguous; max 1–3 high-signal questions with `[Option A/B/C]`; single confirmation turn when clear), **Deep Module Design** (few deep modules, no shallow wrappers), and **Explicit `Target Path` Preference**.
  3. Upgrade `.agents/skills/sdd-coder/SKILL.md` with **Strict Interface Fidelity** (must match exact approved public signatures without silent divergence), **Deep Module Implementation** (no unapproved shallow helper sprawl), and **Boundary-First Red -> Green Execution Proof** (real failing test output before implementation, real passing output after, minimal boundary mocking).
  4. Upgrade `.agents/skills/sdd-verifier/SKILL.md` with **Interface-to-Code Parity Audit** (verify actual exports match spec contracts), **Deep Module & Anti-Sprawl Audit** (flag shallow pass-through wrappers and god-files), and **Real Execution Proof Gate** (observed real test run + entrypoint smoke check where applicable).
  5. Synchronize all 4 updated documents 100% into `create-nexus-kit/lib/templates.js`, `create-nexus-kit/install.sh`, `dist/agensi/nexus-kit/SKILL.md`, and `dist/agensi/nexus-kit/assets/spec-template.md`.
  6. Expand `create-nexus-kit/tests/skills.test.js` with regression assertions covering all new requirements and cross-file parity.
- **Out-of-Scope:**
  - Any changes to CLI runtime hook logic (`agent-hooks.js`), lease engine (`spec-lease.js`), `guard.js`, `mcp.js`, or `nexus.js`.
  - Adding new spec metadata headers (`Test-Path`, `Locked-Interface`, `Max-New-Files`).
  - Version bump / npm publish (handled separately after verification).

---

## 2. Public Interface & Deep Module Map

No new runtime modules or public JS APIs are added. All changes stay within existing documentation/template artifacts:

| File | Role & Contract |
| :--- | :--- |
| `.specify/templates/spec-template.md` | Canonical concise spec template; MUST preserve `Approved-Hash`, `Scope Boundaries`, `Non-Functional Requirements (NFRs)` (`Performance Budget`, `Security & Privacy`, `Backward Compatibility`), `Acceptance Criteria`, `Change Log`. |
| `.agents/skills/sdd-planner/SKILL.md` | Planner skill; MUST preserve YAML frontmatter (`name: sdd-planner`), `## When to use`, `## Workflow`, `Socratic`, `[Option A`, `Pre-flight`, `.specify/constitution.md`, `spec-template.md`, `.specify/tasks/`, `--approve`, `Spec Status Board`, `Agent Handoff Protocol`. |
| `.agents/skills/sdd-coder/SKILL.md` | Coder skill; MUST preserve YAML frontmatter (`name: sdd-coder`), `## When to use`, `## Workflow`, `TDD Red-Green-Refactor`, `Red Phase`, `Green Phase`, `Bounded Self-Healing`, `3`, `.specify/tasks/`, `.specify/constitution.md`, `--verify-spec`, `sdd-verifier`, `Spec Status Board`, `Agent Handoff Protocol`. |
| `.agents/skills/sdd-verifier/SKILL.md` | Verifier skill; MUST preserve YAML frontmatter (`name: sdd-verifier`), `## When to use`, `## Workflow`, `Anti-Fake Test`, `Scope & Dependency Leak`, `.specify/tasks/`, `.specify/constitution.md`, `src/`, `Acceptance Criteria`, `Spec Status Board`, `Agent Handoff Protocol`. |
| `create-nexus-kit/lib/templates.js` | Exact byte-for-byte sync for `specTemplate`, `plannerSkill`, `coderSkill`, `verifierSkill` (verified by `--doctor`). |
| `create-nexus-kit/install.sh` | Exact embedded parity for `spec-template.md` and all 3 `SKILL.md` heredocs. |
| `dist/agensi/nexus-kit/SKILL.md` & `assets/spec-template.md` | Standalone Agent Skill parity reflecting Adaptive Interview, Deep Modules, Interface Fidelity, and Boundary-First TDD. |

### Non-Functional Requirements (NFRs)
- **Performance Budget:** Zero runtime overhead (`0ms` change to `hook-gate` and CLI execution).
- **Security & Privacy:** Zero new dependencies; no weakening of existing anti-self-approval or scope guardrails.
- **Backward Compatibility & Migrations:** 100% compatible with existing 90 unit/integration tests and `--doctor` validation (`0 failed`).

---

## 3. Logic Flow & State Transitions

```mermaid
flowchart LR
    Ask[User Request] --> Inspect[Planner: Read Codebase & Constitution]
    Inspect --> Ambig{Ambiguous or\nTrade-offs?}
    Ambig -- Yes --> Grill[Adaptive Socratic Interview\n1-3 questions + Options A/B/C]
    Grill --> Ambig
    Ambig -- No --> Draft[Draft Compact Contract Spec\nDeep Modules + Explicit Target Path]
    Draft --> Approve[Human Review & --approve SHA-256]
    Approve --> Red[Coder: Boundary-First Tests -> Observe Red]
    Red --> Green[Coder: Deep Module Impl Matching Exact Interface -> Observe Green]
    Green --> Verify[Verifier: Interface Parity + Anti-Sprawl + Anti-Fake + Real Exec Proof]
    Verify -- Pass --> Done([Completed & Lease Closed])
    Verify -- Fail --> Green
```

---

## 4. Edge Cases & Error Handling

- [x] **Template Sync Drift (`--doctor`)**: Any byte difference between root `.specify/templates/spec-template.md` / `.agents/skills/*/SKILL.md` and `create-nexus-kit/lib/templates.js` fails `--doctor`. Must keep 100% exact sync.
- [x] **Legacy Test Keyword Compatibility**: Existing assertions in `tests/skills.test.js`, `tests/cli.test.js`, and `tests/mcp-sampling.test.js` check exact phrases (`Socratic`, `[Option A`, `Pre-flight`, `Non-Functional Requirements (NFRs)`, `TDD Red-Green-Refactor`, `Anti-Fake Test`, `Scope & Dependency Leak`, `Agent Handoff Protocol`, `Spec Status Board`). All must remain intact.
- [x] **Interview Fatigue on Simple Requests**: `sdd-planner` must distinguish clear vs. ambiguous asks (single confirmation turn for clear asks; never ask questions answerable by reading the codebase).
- [x] **Legitimate Small Files vs. Shallow Wrappers**: `sdd-verifier` Deep Module audit must explicitly exempt legitimate contract/type/constant/barrel files (`types.*`, `constants.*`, `index.*`) from shallow-wrapper warnings.

---

## 5. Acceptance Criteria

- [x] **AC-1 (Compact Contract-First `spec-template.md`)**: `.specify/templates/spec-template.md` includes `Clarified Decisions` and `Public Interface & Deep Module Map` sections, eliminates filler prose, and preserves all `--doctor` & NFR checks (`Scope Boundaries`, `Approved-Hash`, `Non-Functional Requirements (NFRs)`, `Performance Budget`, `Security & Privacy`, `Backward Compatibility`, `Acceptance Criteria`, `Change Log`).
- [x] **AC-2 (Adaptive Reverse Interview & Deep Module Planning in `sdd-planner`)**: `.agents/skills/sdd-planner/SKILL.md` enforces reading the codebase before asking, blocking turn-1 spec drafting when requirements are ambiguous (Adaptive Socratic Probing with 1–3 questions and `[Option A/B/C]`), designing few Deep Modules (prohibiting shallow wrapper sprawl), and preferring explicit file paths in `Target Path`.
- [x] **AC-3 (Interface Fidelity & Boundary-First TDD in `sdd-coder`)**: `.agents/skills/sdd-coder/SKILL.md` enforces exact public interface fidelity (no silent signature drift from spec), deep-module implementation without unapproved helper sprawl, and boundary-first TDD Red -> Green execution proof (observed real failing tests before coding, real passing tests after, minimal mocking).
- [x] **AC-4 (Interface Parity, Deep Module & Execution Proof Audit in `sdd-verifier`)**: `.agents/skills/sdd-verifier/SKILL.md` adds explicit Interface-to-Code Parity verification, Deep Module / Anti-Sprawl audit (flagging shallow wrappers while exempting `types`/`constants`/`index`, plus flagging god-files), and Real Execution Proof before closing a spec.
- [x] **AC-5 (100% Ecosystem & Template Parity)**: `create-nexus-kit/lib/templates.js`, `create-nexus-kit/install.sh`, `dist/agensi/nexus-kit/SKILL.md`, and `dist/agensi/nexus-kit/assets/spec-template.md` are 100% synchronized with the updated template and skills, passing `node create-nexus-kit/bin/index.js --doctor .` with `0 failed`.
- [x] **AC-6 (Automated Regression Tests & Strict Scope)**: `create-nexus-kit/tests/skills.test.js` covers `AC-1` through `AC-5` across root files, `templates.js`, `install.sh`, and `dist/agensi/nexus-kit/`; full test suite (`npm test`) passes 100% with zero failures and zero out-of-scope file edits.

---

## 6. Change Log

| Version | Date | Author | Summary |
| :--- | :--- | :--- | :--- |
| `1.0.0` | `2026-12-20` | `sdd-planner` | Initial draft specification for Interface-First, Deep-Module & Verified-Execution SDD Skills upgrade (SPEC-017). |
