# SPEC-016: Active Spec Lease, Unified Glob Matcher & Cross-IDE Deterministic Agent Runtime Hooks

> **Status:** `Completed`  
> **Version:** `1.1.0`  
> **Author:** `sdd-planner`  
> **Date:** 2026-12-18  
> **Approved-By:** `quyettranhuu`  
> **Approved-At:** `2026-12-18T06:50:59.900Z`  
> **Approved-Hash:** `sha256:580b8324dd7f98ecbd7d95871a71946c39e24f43bf67899763a3ee03279724d7`  
> **Upstream Spec Kit:** Compatible with Spec Kit v1.0+  
> **Target Path:** `create-nexus-kit/lib/path-matcher.js`, `create-nexus-kit/lib/spec-lease.js`, `create-nexus-kit/lib/agent-hooks.js`, `create-nexus-kit/lib/guard.js`, `create-nexus-kit/lib/nexus.js`, `create-nexus-kit/lib/mcp.js`, `create-nexus-kit/lib/templates.js`, `create-nexus-kit/bin/index.js`, `create-nexus-kit/install.sh`, `dist/agensi/nexus-kit/SKILL.md`, `create-nexus-kit/tests/agent-hooks.test.js`, `create-nexus-kit/tests/guard.test.js`, `create-nexus-kit/tests/mcp.test.js`

---

## 1. Overview & Objective

### 1.1 Problem Statement
Qua kiểm toán mã nguồn **Nexus Kit v2.5.0** đối chiếu với thực tế kỹ thuật phần mềm Agentic AI cuối năm 2026 (18/12/2026) và vòng kiểm toán Zero-Trust (v1.1.0 hardening), hệ thống cần giải quyết triệt để 5 nhóm vấn đề cốt lõi:
1. **Lỗ hổng "Giấy phép Vĩnh viễn" & Tái mở khóa trái phép từ Spec `Completed`/`Superseded`:**
   - Trong `preCommitHook` (`lib/templates.js`) và `runGuardAudit` (`lib/guard.js`), mọi spec lịch sử đã `Completed` hoặc `Superseded` vẫn cho phép vượt rào.
   - Chống 2 kịch bản qua mặt tinh vi: (a) AI sửa trực tiếp `Status: Completed` thành `In Progress` tại runtime (vì `computeSpecHash` bỏ qua dòng `Status`), và (b) thêm dòng trống vào spec `Completed` cũ để đưa vào `touchedSpecFiles` mà không kiểm tra trạng thái tại revision gốc (`baseRef` / `HEAD`).
2. **Chặn thời gian thực (Deterministic Runtime Interception) & Chống Tự Sửa Chính Sách:**
   - Cung cấp OS-level `PreToolUse` & `Stop` Lifecycle Hooks cho **Google Antigravity** (`.agents/hooks.json`), **Claude Code** (`.claude/settings.json`), và **Cursor** (`.cursor/hooks.json`) chạy `< 50ms` offline (dùng local binary/script, KHÔNG dùng `npx --yes create-nexus-kit@latest` trên hot path).
   - Chặn triệt để hành vi AI tự chỉnh sửa file chính sách bảo mật (`.specify/config.json`, `.agents/hooks.json`, `.claude/settings.json`, `.cursor/hooks.json`, `.git/**`) và chặn mọi biến thể lệnh shell phá rào (`git commit -nm`, `git -c core.hooksPath=...`, comment `# [skip-spec]`, đường dẫn đầy đủ/quoted/backslash `--approve`, `approveSpec(`, và Cursor `beforeShellExecution`).
3. **Chuẩn hóa Đường dẫn An toàn, Khớp Glob Tuyến tính & Chống Bypass Hệ điều hành:**
   - Xóa bỏ hardcode `src/`; hỗ trợ `guardedPaths` qua `.specify/config.json` và `GUARDED PATHS:` (kể cả Markdown in đậm `**GUARDED PATHS:**`) trong `.specify/constitution.md`.
   - Khớp glob bằng thuật toán tuyến tính $O(N \cdot M)$ không ReDoS; phân giải symlink bằng `realpathSync` xuyên qua thư mục con chưa tồn tại cho cả relative và absolute paths (ngăn symlink aliasing/escape và lỗi macOS `/var` $\rightarrow$ `/private/var`); hỗ trợ so khớp không phân biệt hoa thường trên macOS/Windows (`SRC/vibe.js`).
4. **Kiến trúc Module Phi Vòng (Acyclic DAG) & Sửa Lỗi Bảo Mật/Kết Xuất `guard.js`:**
   - Tách `parseSpecMetadata`, `computeSpecHash`, `evaluateSpecLease` sang module lá độc lập `create-nexus-kit/lib/spec-lease.js` nhằm triệt tiêu phụ thuộc vòng `nexus.js` $\leftrightarrow$ `agent-hooks.js` và giữ `nexus.js` < 1.000 dòng.
   - Vá lỗi kết xuất `undefined` tại `guard.js` (`t.hashStatus`, `t.acDone`, `t.progressPercent`), thay `execSync` nối chuỗi bằng `execFileSync('git', [...])` (chặn shell injection), và loại bỏ việc quét đĩa lặp 3 lần trong `guard.js`.
5. **Đồng bộ Toàn diện MCP, Hook Installer & Ecosystem Parity:**
   - `nexus_audit_compliance` thực thi đầy đủ Active Spec Lease; `nexus_check_write_lease` đồng bộ quy tắc `allowTestEdits`.
   - `installAgentHooks` xử lý an toàn `Array.isArray(existing.hooks)`, lọc ở cấp từng handler khi `--force` để không xóa hook của user, bổ sung `NotebookEdit` & `target_file`, và hiển thị rõ lỗi ở CLI.

### 1.2 User Stories
- **As a** Developer / Tech Lead dùng Antigravity, Claude Code hoặc Cursor, **I want** Nexus Kit chặn đứng lệnh sửa file trái phép, lệnh tự sửa file hook/config, hoặc lệnh shell phá rào ngay tại thời điểm gọi tool (`PreToolUse`) trong `< 50ms` không cần mạng **so that** không bao giờ xảy ra Vibe Coding hay policy tampering.
- **As a** Engineering Manager vận hành dự án dài hạn, **I want** các Spec đã `Completed` hoặc `Superseded` tự động khóa chặt quyền ghi (kể cả khi ai đó chạm no-op vào file spec hoặc hạ trạng thái `Status`) trừ khi Spec đó thực sự đang chuyển trạng thái hoàn tất trong cùng commit/PR **so that** luật NO VIBE CODING có hiệu lực tuyệt đối và không thể qua mặt.
- **As a** Maintainer của dự án Monorepo / Next.js / Fullstack trên macOS, Windows và Linux, **I want** cấu hình `guardedPaths` bằng glob tuyến tính chống ReDoS, chống symlink escape và chống bypass hoa/thường được áp dụng đồng nhất trên Runtime Hook, Git Pre-commit, MCP Server và CI Guard.

### 1.3 Scope Boundaries (Ranh giới phạm vi)
- **In-Scope (Bắt buộc triển khai trong SPEC-016 v1.1.0):**
  1. **Unified Path & Linear Glob Matcher (`create-nexus-kit/lib/path-matcher.js`)**:
     - `normalizeRelPath(rawPath, targetDir)`: hỗ trợ `resolveRealPathWithMissingAncestors` trên cả relative và absolute paths khi có `targetDir`, ngăn symlink aliasing vào `guardedPaths` và chặn symlink/path traversal thoát khỏi workspace (trả về `null`, đồng thời reject traversal ngay cả khi không truyền `targetDir`).
     - `matchesPattern(filePath, pattern, options)`: thuật toán khớp glob tuyến tính $O(N \cdot M)$ (0 ReDoS) hỗ trợ exact path, directory prefix, `src/...`, `*`, `**`, tự động case-insensitive trên `darwin`/`win32` (có thể ghi đè qua `options.caseInsensitive`).
     - `loadNexusConfig` / `loadGuardedPaths`: đọc `.specify/config.json` (ưu tiên 1), hoặc dòng `GUARDED PATHS:` / `**GUARDED PATHS:**` trong `.specify/constitution.md` (ưu tiên 2), mặc định `['src/', 'lib/', 'create-nexus-kit/lib/']`.
  2. **Acyclic Active Spec Lease Module (`create-nexus-kit/lib/spec-lease.js`)**:
     - Module lá độc lập (chỉ import `node:fs`, `node:path`, `node:crypto`, `./path-matcher.js`) chứa `parseSpecMetadata`, `computeSpecHash`, `evaluateSpecLease` và được re-export từ `lib/nexus.js` giữ tương thích 100% API cũ, giảm độ dài `lib/nexus.js` xuống dưới 1.000 dòng và triệt tiêu phụ thuộc vòng.
     - `evaluateSpecLease(targetDir, filePaths, options)` hỗ trợ `mode: 'runtime' | 'commit' | 'pr'`, `touchedSpecFiles` (so khớp đúng đường dẫn chuẩn `.specify/tasks/<file>`, không khớp nhầm basename), và `baseSpecStatuses` (map từ revision gốc `baseRef`/`HEAD` để chặn tái mở khóa hoặc no-op touch vào spec đã `Completed`/`Superseded` ở revision gốc).
     - Luôn tính hash thực tế chính xác (không bao giờ gán `integrity: 'VALID'` giả khi bỏ qua hash; phân biệt rõ `HASH_DRIFT` vs `CLOSED_LEASE` cho spec cũ).
  3. **Hardened CI Guard (`create-nexus-kit/lib/guard.js`)**:
     - Dùng `execFileSync('git', [...])` thay cho `execSync` nối chuỗi (loại bỏ shell injection).
     - Kiểm tra trạng thái bản gốc qua `git show <baseRef>:<spec>` cho các spec thay đổi trong PR: chặn mọi hành vi chạm no-op vào spec đã `Completed` ở `baseRef` hoặc hạ `Status` từ `Completed`/`Superseded` về `Approved`/`In Progress`.
     - Loại bỏ quét đĩa lặp 3 lần; sửa lỗi kết xuất `undefined` tại bảng Markdown (`t.hashStatus`, `t.acDone`, `t.progressPercent`) và escape ký tự `|` trong cell.
  4. **Hardened Cross-IDE Deterministic Runtime Agent Hooks (`create-nexus-kit/lib/agent-hooks.js`)**:
     - Loại bỏ `.git/` và `.github/` khỏi `EXEMPT_PREFIXES`.
     - **Chống Policy Self-Tampering tại Runtime:** chặn cứng ghi runtime vào `.specify/config.json`, `.agents/hooks.json`, `.claude/settings.json`, `.cursor/hooks.json`, `.git/**`, và chặn sửa file spec trong `.specify/tasks/` nếu spec hiện tại đang có `Status: Completed` hoặc `Superseded` và nội dung mới hạ trạng thái hoặc giả mạo `Approved-*` headers.
     - **Hardened Shell-Gate:** chuẩn hóa `\\\n`, loại bỏ shell comment `# ...` trước khi kiểm tra `[skip-spec]` (chỉ hợp lệ khi nằm trong giá trị `-m`/`--message`), chặn cờ gộp `-nm`/`-anm`, chặn `git -c core.hooksPath=...`, chặn mọi biến thể `--approve` (đường dẫn đầy đủ, dấu ngoặc kép, backslash Windows, cờ node, `approveSpec(`), và tự định tuyến payload Cursor `beforeShellExecution` có `command` nhưng thiếu `tool_name`.
     - **CWD & Fast Offline Command Resolution:** CLI `hook-gate` chỉ truyền `targetDir` khi người dùng chỉ định đối số vị trí rõ ràng (nếu không sẽ đọc `payload.cwd` / `workspacePaths[0]` / `workspace_roots[0]`); `installAgentHooks` tạo lệnh gọi local/fast (tự phát hiện local CLI path / `./node_modules/.bin/nexus-kit` / `nexus-kit`, không sinh `npx --yes create-nexus-kit@latest` trên hot path).
     - **Safe Hook Merger:** xử lý `Array.isArray(existing.hooks)`, lọc theo từng handler cụ thể thay vì xóa cả group trên `--force`, bổ sung matcher `NotebookEdit` cho Claude và key `target_file` cho Cursor.
  5. **CLI, MCP & Ecosystem Parity (`bin/index.js`, `lib/mcp.js`, `lib/nexus.js`, `lib/templates.js`, `install.sh`, `dist/agensi/nexus-kit/SKILL.md`)**:
     - `bin/index.js`: lệnh `hook-gate` (`enforce-tool`), `init-agent-hooks`, cờ `--with-agent-hooks` (hiển thị rõ `errors`/`skipped` và trả mã thoát lỗi nếu cài thất bại).
     - `lib/mcp.js`: `nexus_audit_compliance` gọi `evaluateSpecLease` và đánh trượt `Superseded`/`Draft`/`In Review`/closed `Completed`; `nexus_check_write_lease` đồng bộ `loadNexusConfig` + `allowTestEdits`/`isTestFilePath`.
     - `lib/templates.js`, `install.sh`, `dist/agensi/nexus-kit/SKILL.md`: đồng bộ `preCommitHook` (glob tuyến tính, case-insensitive OS, bold `GUARDED PATHS:`, kiểm tra `git show HEAD:<spec>` chặn no-op touch spec `Completed` cũ), bổ sung hỗ trợ cờ `--with-agent-hooks` vào `install.sh` và tài liệu hướng dẫn đầy đủ cho `init-agent-hooks`, `hook-gate`, `guardedPaths`.
  6. **Comprehensive Security & Regression Tests (`tests/agent-hooks.test.js`, `tests/guard.test.js`, `tests/mcp.test.js`)**:
     - Siết chặt assertions đúng mã lỗi (`CLOSED_LEASE`, `SUPERSEDED_SPEC`, `POLICY_TAMPER`), phủ đầy đủ test cho toàn bộ 7 Critical + 7 Required findings và cập nhật `mcp.test.js` trong đúng `Target Path`.
- **Out-of-Scope (Dành cho SPEC-017 / SPEC-018 tiếp theo):**
  - Brownfield codebase scanner (`nexus-kit scan`), Dual-Track `--track patch`, và Living Domain Specs (`.specify/domains/`).
  - Quản lý Git Worktree đa tác tử (`nexus-kit worktree`).
  - Nâng cấp MCP protocol lên `2026-07-28` Streamable HTTP / Elicitation và cập nhật `presets.js`.
  - Đóng gói Native Plugin Registry marketplace catalog (`.claude-plugin/marketplace.json`).

---

## 2. Data Models & Interface Contracts

### 2.1 Domain Models (TypeScript / Schemas)

```typescript
export interface NexusConfig {
  guardedPaths?: string[];       // e.g. ["src/**", "app/**", "packages/*/src/**"]
  allowTestEdits?: boolean;      // default: true (allows TDD Red phase)
}

export interface LeaseCheckOptions {
  mode: 'runtime' | 'commit' | 'pr';
  touchedSpecFiles?: string[];                  // Exact repo-relative paths ".specify/tasks/*.md"
  baseSpecStatuses?: Record<string, { status: string; approvedHash: string }>; // From baseRef/HEAD
  guardedPaths?: string[];                      // Optional override; defaults to loadGuardedPaths(targetDir)
}

export interface LeaseViolation {
  type: 'UNSPECCED_CODE' | 'CLOSED_LEASE' | 'SUPERSEDED_SPEC' | 'HASH_DRIFT' | 'UNAPPROVED_SPEC' | 'LEASE_REOPENED';
  file: string;
  specId?: string;
  message: string;
}

export interface SpecLeaseResult {
  allowed: boolean;
  mode: 'runtime' | 'commit' | 'pr';
  guardedPaths: string[];
  checkedFiles: string[];
  authorizedFiles: string[];
  activeSpecs: Array<{
    id: string;
    file: string;
    status: string;
    integrity: 'VALID' | 'DRIFT' | 'UNAPPROVED';
    targetPaths: string[];
    leaseState: 'ACTIVE' | 'CLOSING_IN_CHANGESET' | 'CLOSED' | 'REVOKED';
  }>;
  violations: LeaseViolation[];
}

export type HarnessDialect = 'antigravity' | 'claude' | 'cursor';

export interface HookGateDecision {
  harness: HarnessDialect;
  event: 'PreToolUse' | 'Stop';
  allowed: boolean;
  reason?: string;
  exitCode: number;              // 0 for allow (or Antigravity JSON deny); 2 for Claude/Cursor hard block
  stdoutJson?: Record<string, unknown>;
  stderrMessage?: string;
}
```

### 2.2 CLI & MCP Interface Contracts
- **CLI `nexus-kit hook-gate [target-dir] [options]`** (alias: `enforce-tool`):
  - `[target-dir]` tùy chọn: nếu bỏ trống thì lấy từ `payload.cwd` $\rightarrow$ `payload.workspacePaths[0]` $\rightarrow$ `payload.workspace_roots[0]` $\rightarrow$ `process.cwd()`.
  - `--harness <auto|antigravity|claude|cursor>`, `--event <auto|PreToolUse|Stop>`.
  - Đọc JSON từ `stdin`, xuất JSON ra `stdout` (theo chuẩn harness), thông báo chặn ra `stderr` (Claude/Cursor), thoát bằng `exitCode`.
- **CLI `nexus-kit init-agent-hooks [target-dir] [options]`**:
  - `--harness <all|antigravity|claude|cursor>` (mặc định `all`), `-f, --force`.
  - Tạo lệnh gọi hook cục bộ/nhanh (`node <local-cli>` hoặc `nexus-kit hook-gate` — không dùng `npx --yes create-nexus-kit@latest`).
- **MCP Tool `nexus_check_write_lease`**:
  - Input: `{ filePath: string, targetDir?: string }` (`filePath` required).
  - Output: JSON `SpecLeaseResult` ở chế độ `runtime`, đồng bộ miễn trừ test (`allowTestEdits`) và cảnh báo file chính sách bảo mật.

### 2.3 Non-Functional Requirements (NFRs)
- **Performance Budget:** `evaluateHookEvent` / `nexus-kit hook-gate` hoàn tất trong **< 50ms**, hoạt động **100% offline** (không gọi mạng npm registry hay chạy `git` trên hot path `PreToolUse`). Thuật toán khớp glob đạt độ phức tạp tuyến tính $O(N \cdot M)$ (0 ReDoS).
- **Security & Privacy:**
  - Zero third-party dependencies (`node:fs`, `node:path`, `node:crypto`, `node:child_process`).
  - Dùng `execFileSync` (mảng tham số, không qua shell) cho mọi lệnh `git` trong `guard.js`.
  - Chống symlink aliasing/escape, chống bypass hoa/thường trên macOS/Windows, chống policy self-tampering (`.specify/config.json`, hooks JSON, `.git/**`), chống tái mở khóa spec `Completed`/`Superseded`, và chống mọi biến thể shell bypass `--no-verify` / `--approve`.
- **Backward Compatibility & Migrations:**
  - Tương thích 100% với toàn bộ test hiện có (`cli.test.js`, `e2e-workflow.test.js`, `mcp.test.js`, `mcp-sampling.test.js`, `skills.test.js`, `guard.test.js`).
  - `lib/nexus.js` re-export toàn bộ hàm tách sang `lib/spec-lease.js` giữ nguyên chữ ký công khai.
  - `--doctor` chỉ kiểm tra file agent hook khi file đó tồn tại.

---

## 3. Logic Flow & State Transitions

```mermaid
flowchart TD
    subgraph HookGate [Hardened Runtime PreToolUse Interceptor: nexus-kit hook-gate]
        Stdin[Receive JSON Payload on stdin] --> ResolveDir[Resolve targetDir: arg -> payload.cwd -> workspacePaths/workspace_roots -> cwd]
        ResolveDir --> Detect[Detect Harness & Event: Antigravity / Claude / Cursor]
        Detect --> EventType{Event Type?}
        
        EventType -- Stop --> CheckLoop{continuationActive or\nstop_hook_active == true?}
        CheckLoop -- Yes --> AllowStop([Allow Stop - Prevent Loop])
        CheckLoop -- No --> CheckDrift{Any In-Progress Spec\nhas HASH_DRIFT?}
        CheckDrift -- Yes --> ForceContinue([Block Stop / Continue with Drift Alert])
        CheckDrift -- No --> AllowStop

        EventType -- PreToolUse --> ToolKind{Tool Type?\nFile / Shell / Cursor command}
        ToolKind -- Shell / command --> NormCmd[Normalize backslash-newlines & strip comments]
        NormCmd --> CheckShell{Bypass --no-verify/-nm/core.hooksPath\nwithout -m skip-spec OR\nany --approve / approveSpec?}
        CheckShell -- Yes --> DenyAction([HARD DENY\nAntigravity: decision=deny\nClaude/Cursor: exit 2 + stderr])
        CheckShell -- No --> AllowAction([ALLOW - exit 0])

        ToolKind -- File Write/Edit --> RealPath[resolveRealPathWithMissingAncestors + Case-Aware Match]
        RealPath --> IsPolicy{Protected Policy File or\nTampering Completed/Superseded Spec?}
        IsPolicy -- Yes --> DenyAction
        IsPolicy -- No --> IsExempt{Safe .specify/draft, .agents/skills,\ntests/ or NOT in guardedPaths?}
        IsExempt -- Yes --> AllowAction
        IsExempt -- No --> CheckLease[evaluateSpecLease mode=runtime]
        CheckLease --> LeaseValid{Active Approved/In-Progress Spec\nwith VALID SHA-256?}
        LeaseValid -- No --> DenyAction
        LeaseValid -- Yes --> AllowAction
    end
```

---

## 4. Edge Cases & Error Handling

- [x] **Closed Spec Re-Opening & No-Op Touch**: Sửa `Status: Completed` thành `In Progress` tại runtime bị `PreToolUse` chặn; thêm dòng trống vào spec đã `Completed` ở `baseRef`/`HEAD` bị `guard.js` và `pre-commit` từ chối qua kiểm tra `git show <base>:<spec>`.
- [x] **Policy Self-Tampering**: AI ghi đè `.specify/config.json`, `.agents/hooks.json`, `.claude/settings.json`, `.cursor/hooks.json`, hoặc `.git/**` bị `PreToolUse` chặn cứng.
- [x] **Symlink Aliasing & macOS Missing Subdir**: Symlink `docs/alias.js -> ../src/app.js` được phân giải về `src/app.js` và bị chặn; symlink `src/out -> /etc/passwd` bị từ chối (`null`); tạo file mới trong thư mục con chưa tồn tại trên macOS (`/private/var/.../src/newdir/a.js`) vẫn phân giải đúng đường dẫn và bị kiểm soát.
- [x] **OS Case-Insensitive Bypass**: Trên macOS/Windows, ghi vào `SRC/vibe.js` hoặc `Src/App.ts` vẫn khớp `guardedPaths: ['src/']` và bị chặn.
- [x] **Glob ReDoS Resilience**: Các mẫu độc hại như `**/**/**/**/**/**/nope` hoặc `src/*a*a*a*a*a*a*a*a*a*a*a*b` hoàn tất trong `< 5ms` bằng bộ khớp tuyến tính $O(N \cdot M)$.
- [x] **Shell Bypass Variants & Cursor `beforeShellExecution`**: Chặn `git commit -nm`, `git -c core.hooksPath=/dev/null commit`, `# [skip-spec]` comment injection, `./node_modules/.bin/nexus-kit --approve`, `node "bin/index.js" --approve`, `approveSpec(`, và payload Cursor chỉ có `{ command, cwd }`.
- [x] **Non-Destructive Hook Merge & Malformed Arrays**: `existing.hooks = []` không bị âm thầm nuốt mất khi ghi JSON; `--force` chỉ thay đúng handler của Nexus Kit mà giữ nguyên các hook khác trong cùng matcher group.
- [x] **Stop Hook Infinite Loop Prevention**: `continuationActive: true` (Antigravity) hoặc `stop_hook_active: true` (Claude Code) luôn cho phép dừng ngay lập tức.

---

## 5. Acceptance Criteria (Tiêu chí nghiệm thu)

- [x] **AC-1 (Hardened Linear Path & Glob Matcher)**: `create-nexus-kit/lib/path-matcher.js` dùng bộ khớp glob tuyến tính $O(N \cdot M)$ (chống ReDoS), phân giải symlink xuyên thư mục cha chưa tồn tại cho cả relative và absolute paths, hỗ trợ case-insensitive trên macOS/Windows, đọc được cả `.specify/config.json` lẫn `**GUARDED PATHS:**` in đậm trong `constitution.md`.
- [x] **AC-2 (Acyclic Active Spec Lease & Anti-Reopen Gate)**: Tách `parseSpecMetadata`, `computeSpecHash`, `evaluateSpecLease` sang module lá `create-nexus-kit/lib/spec-lease.js` (không phụ thuộc vòng, `lib/nexus.js` < 1.000 dòng); đóng triệt để bypass từ spec `Completed`/`Superseded` kể cả no-op touch và status downgrade bằng kiểm tra `baseSpecStatuses` (`git show <baseRef>:<spec>` / `HEAD:<spec>`); so khớp chính xác đường dẫn `.specify/tasks/<file>` và không gán `integrity: 'VALID'` giả.
- [x] **AC-3 (Guard Bugfix, ExecFile Safety & Single-Pass Audit)**: `create-nexus-kit/lib/guard.js` sửa lỗi `undefined` (`t.hashStatus`, `t.acDone`, `t.progressPercent`), escape ký tự `|` trong Markdown, dùng `execFileSync` (chặn shell injection), và loại bỏ quét đĩa lặp 3 lần.
- [x] **AC-4 (Hardened Cross-IDE Runtime Hook Gate Engine)**: `create-nexus-kit/lib/agent-hooks.js` và CLI `hook-gate` tôn trọng `payload.cwd`/`workspacePaths`/`workspace_roots`, chặn policy self-tampering (`.specify/config.json`, hooks JSON, `.git/**`, đảo trạng thái spec `Completed`/`Superseded`), chặn đầy đủ biến thể shell bypass + Cursor `beforeShellExecution`, chạy `< 50ms` offline (lệnh cài đặt không dùng `npx --yes create-nexus-kit@latest`), và hỗ trợ `Stop` hook chống lặp vô hạn.
- [x] **AC-5 (Safe Multi-IDE Hook Installer & Doctor Integration)**: `init-agent-hooks` & `--with-agent-hooks` hợp nhất an toàn JSON (xử lý cả `hooks: []`, bảo toàn co-located user hooks khi `--force`, đủ `NotebookEdit` & `target_file`), hiển thị rõ lỗi ở `bin/index.js`, và được `--doctor` xác thực khi tồn tại.
- [x] **AC-6 (Full MCP Lease & Compliance Integration)**: `create-nexus-kit/lib/mcp.js` nâng cấp `nexus_audit_compliance` gọi `evaluateSpecLease` (đánh trượt `Superseded`/`Draft`/closed `Completed`) và đồng bộ `nexus_check_write_lease` với `allowTestEdits`/`isTestFilePath`.
- [x] **AC-7 (Complete Ecosystem Parity)**: Đồng bộ hóa 100% `preCommitHook` (linear glob, case-aware, bold `GUARDED PATHS:`, `HEAD` base-revision check) cùng tài liệu & cờ `--with-agent-hooks` / `init-agent-hooks` / `hook-gate` vào `lib/templates.js`, `install.sh`, và `dist/agensi/nexus-kit/SKILL.md`.
- [x] **AC-8 (Strict Scope & Comprehensive Security/Regression Suite)**: Không có file nào bị sửa ngoài `Target Path` (đã bao gồm `spec-lease.js` và `mcp.test.js`); siết chặt assertions đúng mã lỗi (`CLOSED_LEASE`, `SUPERSEDED_SPEC`) và phủ test đầy đủ cho symlink, case-insensitive, ReDoS, policy tampering, shell bypass variants, base-ref no-op touch, hook merge `--force`/`hooks: []`, `payload.cwd`, `--with-agent-hooks`, và `nexus_audit_compliance`; 100% test suites pass và `--doctor` đạt `0 failed`.

---

## 6. Change Log

| Version | Date | Author | Summary |
| :--- | :--- | :--- | :--- |
| `1.0.0` | `2026-12-18` | `sdd-planner` | Initial draft specification for Active Spec Lease, Unified Glob Matcher & Cross-IDE Deterministic Agent Runtime Hooks (SPEC-016). |
| `1.1.0` | `2026-12-18` | `sdd-planner` | Security & Architecture Hardening following Zero-Trust Audit: added `lib/spec-lease.js` & `tests/mcp.test.js` to Target Path; added policy self-tampering block, base-revision anti-reopen check, symlink/case-insensitive/ReDoS hardening, `execFileSync` safety, fast local hook invocation, complete AC-6/AC-7 parity, and strict regression test criteria. |
