# Changelog

All notable changes to **Nexus Kit** (`create-nexus-kit`) will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [2.6.2] - 2026-12-20

### Changed
- **Interface-First, Deep-Module & Verified-Execution SDD Skills (`SPEC-017`)**:
  - Compacted `.specify/templates/spec-template.md` around `Clarified Decisions` and `Public Interface & Deep Module Map` while preserving full `createSpecDraft` and `--doctor` compatibility.
  - Upgraded `sdd-planner` with codebase-first Adaptive Socratic Probing, Deep Module design (prohibiting shallow wrapper sprawl), and explicit `Target Path` guidance.
  - Upgraded `sdd-coder` with strict Interface Fidelity and Boundary-First TDD (`Red -> Green`, real execution proof over heavy mocking).
  - Upgraded `sdd-verifier` with Interface-to-Code Parity, Deep Module / Anti-Sprawl audit (exempting `types.*`, `constants.*`, `index.*`), and Real Execution Proof checks.
  - Synchronized across `lib/templates.js`, `install.sh`, and `dist/agensi/nexus-kit/` (**94 passing tests**).
- Rewrote English, Vietnamese, and npm READMEs plus `CONTRIBUTING.md` and `GUIDE.md` in a concise engineering tone.

---

## [2.6.1] - 2026-12-18

### Changed
- Redesigned English, Vietnamese, and npm package READMEs with custom `nex` vector SVG logo and 321 KB animated Runtime Hook demo GIF (`docs/assets/demo.gif`).
- Added GitHub Marketplace `branding` (`icon: shield`, `color: blue`) to `action.yml`.

### Fixed
- Fixed GitHub Actions CI workflow (`fetch-depth: 0` + tracked `dist/agensi/nexus-kit/`).

---

## [2.6.0] - 2026-12-18

### Added
- **Cross-IDE Deterministic Runtime Agent Hooks (`SPEC-016`)**:
  - New `nexus-kit hook-gate` (alias `enforce-tool`) offline interceptor (`<50ms`, zero dependencies) enforcing Active Spec Leases on `PreToolUse` and `Stop` lifecycle events across **Google Antigravity** (`.agents/hooks.json`), **Claude Code** (`.claude/settings.json`), and **Cursor IDE** (`.cursor/hooks.json`).
  - New `nexus-kit init-agent-hooks` subcommand and `--with-agent-hooks` flag (CLI & `install.sh`) with safe non-destructive JSON merging, co-located user hook preservation on `--force`, and `--doctor` validation.
  - New MCP tool `nexus_check_write_lease` synchronized with `allowTestEdits` and `guardedPaths`.
- **Unified Linear Glob Matcher & Configurable `guardedPaths` (`lib/path-matcher.js`)**:
  - ReDoS-safe $O(N \cdot M)$ glob matching (`src/**`, `packages/*/src/**`, `src/...`) configurable via `.specify/config.json` or `**GUARDED PATHS:**` in `.specify/constitution.md`.
  - Dangling-symlink resolution, workspace containment enforcement, and OS case-insensitive matching on macOS/Windows.
- **Acyclic Active Spec Lease Engine (`lib/spec-lease.js`)**:
  - Extracted `parseSpecMetadata`, `computeSpecHash`, and `evaluateSpecLease` into a zero-cycle leaf module (keeping `lib/nexus.js` under 1,000 lines with 100% API compatibility).

### Security
- **Closed Permanent-License Loophole:** Historical `Completed` and `Superseded` specifications now automatically close write leases across Runtime Hooks, Git `pre-commit`, MCP `nexus_audit_compliance`, and CI `nexus-guard`, blocking no-op touches, status downgrades, two-commit bypasses, and closed-hash cloning.
- **Policy Self-Tampering & Shell Bypass Hardening:** Blocks runtime edits to `.specify/config.json`, `.specify/constitution.md`, IDE hook files, and `.git/**`; enforces a strict AI spec status transition allowlist; and introduces a quote-aware shell tokenizer blocking command substitutions (`$(...)`, backticks), wrappers (`env`, `bash -c`, `eval`), `git commit --no-verify`/`-n`/`core.hooksPath`, `GIT_CONFIG_*`, and AI `--approve` self-approval.
- **CI Guard & MCP Hardening:** Switched `guard.js` to `execFileSync` with leading-dash ref validation, NUL-delimited `-z` git output, trusted base `guardedPaths`, and `POLICY_TAMPER` detection; blocked MCP metadata newline/backtick injection and enforced workspace containment.

### Fixed
- Fixed `undefined` cells in `guard.js` Spec Status Board Markdown summary and eliminated redundant 3x disk scans.
- Expanded automated test suite to **90 passing tests across 18 suites**.

---

## [2.5.0] - 2026-11-24

### Added
- **Enterprise CI/CD Spec Enforcement Gate (`SPEC-015` - Phase 3)**:
  - **Core Guard Engine (`create-nexus-kit/lib/guard.js`)**:
    - Centralized git diff audit (`runGuardAudit`) comparing PR head branch against base branch (`origin/main`, `GITHUB_BASE_REF`).
    - Enforces NO VIBE CODING on Remote/PRs by detecting un-specced changes in `src/`, spec hash drift, and scope leaks.
    - Supports safe bypass mechanism via `[skip-spec]` directive in commit logs or PR titles, plus advisory `--warn-only` mode.
    - Renders visual Spec Status & Compliance markdown report compatible with GitHub Actions Step Summary (`$GITHUB_STEP_SUMMARY`).
    - Provides automatic sticky PR commenting via native GitHub REST API (`fetch`) without external dependencies.
  - **CLI Command `nexus-kit guard`**:
    - Added `guard` subcommand (aliases: `ci`, `check-pr`) to `create-nexus-kit` CLI supporting `--base`, `--head`, `--strict`, `--warn-only`, `--json`, `--summary`, `--comment-pr`, and `--token`.
  - **Reusable GitHub Action & Workflow**:
    - Created root composite GitHub Action (`action.yml`) allowing external repositories to adopt Spec Guard (`uses: TranHuuQuyet/nexus-kit@v2.5.0`).
    - Configured CI workflow `.github/workflows/nexus-guard.yml` automatically guarding pull requests into `main`.
  - **Automated Regression Tests**:
    - Added dedicated test suite `create-nexus-kit/tests/guard.test.js` validating detection rules, branch diffing, bypass directives, and CLI flags, bringing test suite to **69 passing tests across 12 suites**.

---

## [2.4.0] - 2026-11-23

### Added
- **Subagent Handoff Protocol & Native MCP Sampling Audit (`SPEC-014` - Phase 2)**:
  - **Universal Subagent Handoff Protocol**:
    - Embedded `## Agent Handoff Protocol` into all 3 SDD skills (`sdd-planner`, `sdd-coder`, `sdd-verifier`) providing standardized handoff instructions (`/sdd-coder`, `/sdd-verifier`, and remediation handback).
    - Enforced Rule 5 (Agent Handoff Protocol) across all 6 IDE adapters (`AGENTS.md`, `CLAUDE.md`, `.cursor/rules/nexus-kit.mdc`, `.github/copilot-instructions.md`, `.windsurfrules`, `.clinerules`).
  - **Native MCP Sampling & Hybrid Compliance Audit (`nexus_audit_compliance`)**:
    - Upgraded `create-nexus-kit/lib/mcp.js` with bidirectional JSON-RPC duplexing: captures `clientCapabilities` on `initialize` and dispatches server-to-client requests (`dispatchClientRequest`).
    - Registered and implemented `nexus_audit_compliance` tool in MCP Server performing 4-tier audit:
      1. Cryptographic Spec Hash verification against `.specify/tasks/`.
      2. Git Diff Scope leak detection against declared `Target Path`.
      3. Anti-Fake Test Heuristics scanning for empty test blocks or trivial assertions.
      4. Native MCP Sampling (`sampling/createMessage`) requesting host AI semantic review, with graceful fallback if the client lacks sampling or times out (20s).
  - **Ecosystem Parity & Automated Tests**:
    - Synchronized all changes 100% across `create-nexus-kit/lib/templates.js`, `create-nexus-kit/install.sh`, and `dist/agensi/nexus-kit/SKILL.md`.
    - Added dedicated automated test suite `create-nexus-kit/tests/mcp-sampling.test.js` validating protocol registration, duplex sampling requests, and template parity, bringing total test suite to **62 passing tests across 12 suites**.

---

## [2.3.0] - 2026-11-22

### Added
- **Agentic Skills Evolution (`SPEC-013` - Phase 1)**:
  - **`sdd-planner`**:
    - **Socratic Clarifying Probing**: Prompts AI to ask concise questions offering concrete architectural options (`[Option A: ...]`, `[Option B: ...]`, `[Option C: ...]`) when requests lack technical details.
    - **Pre-flight Codebase Inspection**: Inspects existing domain models and utilities before drafting specs to prevent duplicate code and maximize reuse.
  - **`spec-template.md`**:
    - **Non-Functional Requirements (NFRs)**: Standardized section `2.3 Non-Functional Requirements (NFRs)` covering Performance Budgets, Security & Privacy (OWASP compliance), and Backward Compatibility / Migrations.
  - **`sdd-coder`**:
    - **Mandatory TDD Red-Green-Refactor Loop**: Enforces writing automated tests mapping `AC-1`..`AC-N` first (`Red`), implementing minimal code in `src/` to satisfy tests (`Green`), and refactoring for strict types and clean architecture.
    - **Bounded Self-Healing Policy**: Authorizes up to 3 automated remediation cycles based on stack traces; strictly prohibits lowering the quality bar (no test deletion, no trivial mocks, no empty assertions).
  - **`sdd-verifier`**:
    - **Anti-Fake Test Gate**: Audits test code to reject trivial assertions (e.g. `expect(true).toBe(true)`), empty tests, or excessive mocking that bypasses unit logic.
    - **Git Diff Scope & Dependency Leak Gate**: Verifies that modified files strictly match `Target Path` and audits manifests for unauthorized dependencies.
  - **Scaffolding & Ecosystem Parity**:
    - Synchronized all rules across `.agents/skills/`, `.specify/templates/`, `create-nexus-kit/lib/templates.js`, `create-nexus-kit/install.sh`, and `dist/agensi/nexus-kit/SKILL.md`.
    - Added dedicated automated test suite `create-nexus-kit/tests/skills.test.js` bringing test suite to **56 passing tests across 12 suites**.

---

## [2.2.0] - 2026-11-18

### Added
- **Auto Status Board in Chat Across All AI IDEs & Agents (`SPEC-012`)**:
  - Updated all 3 SDD Skills (`sdd-planner`, `sdd-coder`, `sdd-verifier`) and all 6 IDE adapters (`AGENTS.md`, `CLAUDE.md`, `.cursor/rules/nexus-kit.mdc`, `.github/copilot-instructions.md`, `.windsurfrules`, `.clinerules`) with a deterministic 3-tier Spec Status Board reporting rule:
    1. Prefer MCP resource `nexus://board` if connected.
    2. Otherwise run `nexus-kit board` / `npx create-nexus-kit board`.
    3. Offline/sandbox fallback: read `.specify/tasks/*-spec.md` and render a Markdown Status Board table.
  - Updated MCP workflow prompts (`sdd_plan`, `sdd_implement`, `sdd_verify`) in `lib/mcp.js` to include Status Board reporting.
  - Synchronized `install.sh` and root repository templates 100% with `lib/templates.js`.

---

## [2.1.1] - 2026-11-18

### Fixed
- **`install.sh` Pre-commit Hook Parity**: Synchronized `create-nexus-kit/install.sh` with the v2.1+ Git pre-commit hook supporting requirement drift blocking and fine-grained Scoped Target Path enforcement.
- **Metadata & Multi-Value `Target Path` Parsing**: Fixed `parseSpecMetadata` in `lib/nexus.js` (to support spaced keys such as `Target Path` and `Upstream Spec Kit`) and `parseMeta` in `lib/templates.js` / `install.sh` so comma-separated, backtick-wrapped paths (e.g., `` `src/auth/`, `src/utils/` ``) are preserved without truncation.
- **Canonical Hash Alignment**: Aligned `computeSpecHash` (`lib/nexus.js`) and hook `computeHash` (`lib/templates.js` & `install.sh`) to identically normalize both `- [x]` and `* [x]` checkboxes.
- **MCP `nexus_verify_spec` Consistency**: Added `In Progress` status validation in `lib/mcp.js` to match CLI `--verify-spec` behavior.
- **Accurate AC Counting**: Updated `getTasksSummary` to count explicit `**AC-` acceptance criteria without inflation from Edge Case checkboxes.
- **YAML Frontmatter Parser Edge Cases**: Added UTF-8 BOM stripping, preserved newlines for literal block scalars (`|` / `|-`), and added length guard for single-character quotes.
- **CLI Step Numbering**: Fixed sequential numbering of "Next steps" when scaffolding into `.` (`npx create-nexus-kit .`).

### Added
- Comprehensive regression tests expanding the suite to **50 tests across 12 suites** (direct unit tests for `verifySpecForCoding`, `parseSpecMetadata`, `computeSpecHash`, multi-value & wildcard `Target Path`, `install.sh --with-hooks`, MCP `In Progress`, and MCP `force: true`).

---

## [2.1.0] - 2026-11-16

### Security & Governance Hardening
- **Anti-Self-Approval Gate**: Removed `nexus_approve_spec` from exposed `MCP_TOOLS`; invoking it via MCP returns a `[FORBIDDEN]` error. Specification approval is strictly a human-exclusive action via CLI (`nexus-kit --approve <spec-file>`).
- **Spec Non-Overwrite Protection**: `createSpecDraft` now defaults to `force: false` and throws if a specification file already exists, preventing accidental loss of approved specs or hashes.
- **Strict `approveSpec` Path & Format Boundaries**: Enforced that approved targets must reside inside `.specify/tasks/`, end with `-spec.md` or `.spec.md`, and contain a valid `# SPEC-[ID]: [Title]` heading.
- **Scoped Git Hard Gate**: Upgraded `.git/hooks/pre-commit` to inspect every individual staged file in `src/` and verify coverage against the `Target Path` metadata of valid approved specifications.

---

## [2.0.1] - 2026-11-16

### Changed & Fixed
- Modularized `create-nexus-kit/lib/nexus.js` by extracting `lib/templates.js` and `lib/presets.js`.
- Hardened `createSpecDraft` against directory traversal in task IDs.
- Hardened `extractSectionContent` heading termination boundaries (`#` and `##`).

---

## [2.0.0] - 2026-11-16

### Added
- **Native Model Context Protocol (MCP) Server** (`nexus-kit mcp`): Zero-dependency JSON-RPC 2.0 server over `stdio` exposing tools (`nexus_check_constitution`, `nexus_get_specs`, `nexus_verify_spec`, `nexus_doctor`, `nexus_create_spec`), resources (`nexus://constitution`, `nexus://specs`, `nexus://board`), and SDD workflow prompts (`sdd_plan`, `sdd_implement`, `sdd_verify`).

---

## [1.7.0] - 2026-11-15

### Added
- **Terminal Status Board** (`nexus-kit board` / `nexus-kit board --json`): Visual ANSI task table showing versions, statuses, cryptographic integrity, AC progress bars, and drift alerts.
- **Tech Stack Presets** (`--preset <name>`): Built-in presets for `nextjs`, `fastapi`, `nestjs`, `react`, and `node`.

---

## [1.6.0] - 2026-11-15

### Added
- **Git Pre-commit Hard Gates** (`nexus-kit init-hooks` / `--with-hooks`): Executable `.git/hooks/pre-commit` blocking un-spec'd commits in `src/`.
- **Windsurf & Cline IDE Adapters**: Added `.windsurfrules` and `.clinerules`.

---

## [1.5.0] - 2026-11-11

### Added
- Short `nexus-kit` CLI binary alias alongside `create-nexus-kit`.
- Step-by-step usage walkthroughs (`GUIDE.md`, `GUIDE.vi.md`).

---

## [1.4.0] - 2026-11-10

### Added
- Spec approval lifecycle (`--approve`, `--verify-spec`) with canonical SHA-256 integrity hashing and anti-drift verification.
- End-to-End SDD workflow automated tests.

---

## [1.3.0] - 2026-11-10

### Added
- Non-overwrite safety by default (`--force` required to overwrite existing files).
- Deep `--doctor` integrity validator and `AGENTS.md` open-standard adapter.

---

## [1.2.0] - 2026-11-10

### Added
- Multi-IDE adapters (`CLAUDE.md`, `.cursor/rules/nexus-kit.mdc`, `.github/copilot-instructions.md`).
- Production-grade SDD Skills Triad (`sdd-planner`, `sdd-coder`, `sdd-verifier`).
