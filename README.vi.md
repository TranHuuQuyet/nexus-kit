<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/banner-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/banner-light.svg" />
    <img src="docs/assets/banner-light.svg" alt="Nexus Kit — Spec-Driven Development for AI Agents" width="560" />
  </picture>
</p>

<p align="center">
  <a href="README.md"><b>English</b></a> | <b>Tiếng Việt</b>
</p>

<h3 align="center">
  Chặn đứng AI Vibe Coding. Mọi chỉnh sửa code của AI đều phải có Spec được con người phê duyệt — thực thi cứng ở Runtime, Pre-Commit, MCP và CI/CD.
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

## Tại sao cần Nexus Kit?

Các file luật dạng prompt (`AGENTS.md`, `CLAUDE.md`, `.cursorrules`) chỉ là lời nhắc — AI Agent vẫn có thể tự ý sửa lan ngoài phạm vi, bỏ qua test hoặc viết code không có thiết kế. **Nexus Kit** biến Phát triển Hướng Đặc tả (Spec-Driven Development — SDD) thành **hàng rào kỹ thuật tất định, không dependency** xuyên suốt IDE, Git, MCP và CI/CD.

| Không có Nexus Kit (Chỉ dùng file Rules/Prompt) | Có Nexus Kit (`v2.6.0`) |
| :--- | :--- |
| AI tự ý sửa `src/` hoặc `app/` khi chưa có Spec được duyệt ("vibe coding") | **Runtime Agent Hooks (`<50ms` offline)** chặn trực tiếp `PreToolUse` trên Antigravity, Claude Code & Cursor ngay trước khi ghi xuống đĩa |
| Các Spec `Completed` cũ vô tình trở thành "giấy phép vĩnh viễn" cho AI sửa code | **Active Spec Lease** tự động khóa quyền ghi khi Spec đã `Completed`/`Superseded`, chặn no-op touch, hạ trạng thái & clone mã băm |
| AI có thể tự sửa file config/hooks, chạy `git commit --no-verify`, hoặc tự `--approve` | **Policy & Shell Hard Gate** chặn sửa `.specify/`, file hook, `.git/hooks`, `core.hooksPath`, `--no-verify` và tự phê duyệt `--approve` |
| Chỉ chạy được trên 1 IDE hoặc kéo theo nhiều thư viện nặng nề | **0 third-party dependencies** (chỉ dùng Node.js `>=18` built-ins), hoạt động độc lập trên **6 AI IDE** và hỗ trợ glob `guardedPaths` cho monorepo |

---

## Cài đặt nhanh trong 30 giây

```bash
# 1. Khởi tạo dự án mới kèm Git Pre-commit + Cross-IDE Runtime Hooks
npx create-nexus-kit@latest my-app --preset nextjs --with-hooks --with-agent-hooks

# 2. Hoặc tích hợp an toàn vào dự án sẵn có (mặc định không ghi đè file cũ)
npx create-nexus-kit@latest . --with-hooks --with-agent-hooks

# 3. Kiểm tra sức khỏe hệ thống & xem Bảng trạng thái Spec
npx create-nexus-kit@latest --doctor
npx create-nexus-kit@latest board
```

<details>
<summary><b>Các cách cài đặt khác (Global CLI & Shell Script)</b></summary>

```bash
# Cài global (dùng lệnh ngắn `nexus-kit`)
npm install -g create-nexus-kit
nexus-kit init-hooks          # Cài Git pre-commit hard gate
nexus-kit init-agent-hooks    # Cài Runtime Hooks cho Antigravity, Claude Code & Cursor

# Cài bằng Shell Script (không cần Node.js trước)
curl -sL https://raw.githubusercontent.com/TranHuuQuyet/nexus-kit/main/create-nexus-kit/install.sh | bash -s -- --with-hooks --with-agent-hooks
```

</details>

---

## Xem hoạt động thực tế

<p align="center">
  <img src="docs/assets/demo.gif" alt="Nexus Kit Runtime Hook chặn AI sửa code trái phép, phê duyệt SHA-256 và Spec Status Board" width="88%" />
</p>

---

## Cơ chế hoạt động: 4 Lớp Bảo Vệ Tất Định

```mermaid
flowchart LR
    AI["AI Agent\n(Antigravity · Claude · Cursor)"] --> L1

    subgraph Defense["4 Lớp Kiểm Soát Nexus Kit"]
        direction LR
        L1["1. Runtime Hook\nPreToolUse / Stop\n(<50ms offline)"]
        L2["2. Git Pre-Commit\nSHA-256 + Active Lease\n+ Chống tái mở khóa"]
        L3["3. Native MCP Server\n7 Tools · 3 Resources\n+ Sampling Audit"]
        L4["4. CI/CD Guard\nPR Diff + Policy Tamper\n+ Step Summary"]
        L1 --> L2 --> L3 --> L4
    end

    L4 --> Main["Nhánh main an toàn\n(100% Code có Spec)"]
```

### Tùy biến `guardedPaths` (Monorepo, Fullstack, Đa ngôn ngữ)
Không còn bị bó cứng trong `src/`. Cấu hình các thư mục cần Active Spec Lease bằng glob tuyến tính chống ReDoS (`src/**`, `app/**`, `packages/*/src/**`):

- **Cách 1 — `.specify/config.json` (ưu tiên cao nhất):**
  ```json
  {
    "guardedPaths": ["src/**", "app/**", "packages/*/src/**"],
    "allowTestEdits": true
  }
  ```
- **Cách 2 — `.specify/constitution.md`:**
  ```markdown
  - **GUARDED PATHS:** `src/**`, `packages/*/src/**`
  ```

---

## Các AI IDE & Harness được hỗ trợ

| IDE / Agent | File luật (Adapter) | Agent Skills (`SKILL.md`) | Runtime Hooks (`PreToolUse`/`Stop`) | Native MCP |
| :--- | :--- | :---: | :---: | :---: |
| **Google Antigravity** | `AGENTS.md` | `.agents/skills/` | `.agents/hooks.json` | Đã xác thực |
| **Claude Code** | `CLAUDE.md` | `.agents/skills/` | `.claude/settings.json` | Đã xác thực |
| **Cursor IDE** | `.cursor/rules/nexus-kit.mdc` | `.agents/skills/` | `.cursor/hooks.json` (`failClosed: true`) | Đã xác thực |
| **Windsurf Cascade** | `.windsurfrules` | `.agents/skills/` | — | Đã xác thực |
| **Cline / Roo Code** | `.clinerules` | `.agents/skills/` | — | Đã xác thực |
| **GitHub Copilot** | `.github/copilot-instructions.md` | `.agents/skills/` | — | — |

---

## Quy trình SDD hằng ngày

```text
1. Lập Spec (/sdd-planner) ➔ 2. Người duyệt (--approve) ➔ 3. Code (/sdd-coder) ➔ 4. Kiểm toán (/sdd-verifier)
```

1. **Lập Spec (`/sdd-planner`)**: Yêu cầu AI lên kế hoạch tính năng. Agent đọc `.specify/constitution.md`, hỏi làm rõ yêu cầu, và tạo `.specify/tasks/001-feature-spec.md` (`Status: Draft`) có `Target Path`, NFRs và tiêu chí nghiệm thu `AC-1`..`AC-N`.
2. **Cổng phê duyệt của con người (`--approve`)**: Bạn đọc lại Spec rồi chạy lệnh khóa mã băm SHA-256 *(AI không bao giờ tự duyệt được)*:
   ```bash
   npx create-nexus-kit@latest --approve .specify/tasks/001-feature-spec.md
   ```
3. **Triển khai (`/sdd-coder`)**: Agent chạy `--verify-spec`, nhận **Active Spec Lease** đúng phạm vi `Target Path` và code theo vòng lặp TDD Red-Green-Refactor.
4. **Kiểm toán & Đóng task (`/sdd-verifier`)**: Kiểm tra scope leak, chống test giả, đánh dấu `[x]` từng AC, chuyển `Status: Completed` (tự động đóng quyền ghi), và chạy `--doctor`.

---

## Native MCP Server & CI/CD GitHub Action

### 1. Native MCP Server (`stdio`, 0 Dependency)
Dán vào `.cursor/mcp.json`, Claude Desktop (`claude_desktop_config.json`), hoặc cấu hình MCP của Antigravity:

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

- **7 Tools:** `nexus_check_constitution`, `nexus_get_specs`, `nexus_verify_spec`, `nexus_check_write_lease`, `nexus_audit_compliance`, `nexus_create_spec`, `nexus_doctor` *(cố tình không mở lệnh approve qua MCP để chặn AI tự duyệt)*
- **3 Resources:** `nexus://constitution`, `nexus://specs`, `nexus://board`
- **3 Prompts:** `sdd_plan`, `sdd_implement`, `sdd_verify`

### 2. GitHub Action (`Nexus Kit Guard`)
Tự động kiểm tra Active Spec Lease, sai lệch mã băm và hành vi sửa lén chính sách trên mọi Pull Request:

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

## Tham chiếu CLI & Presets

<details>
<summary><b>Toàn bộ lệnh CLI & cờ tùy chọn</b></summary>

```bash
# Khởi tạo & Cài Hook
npx create-nexus-kit@latest [dir] [--preset nextjs|fastapi|nestjs|react|node] [--with-hooks] [--with-agent-hooks] [--force]
npx create-nexus-kit@latest init-hooks [dir] [--force]
npx create-nexus-kit@latest init-agent-hooks [dir] [--harness all|antigravity|claude|cursor] [--force]

# Vòng đời Spec & Kiểm tra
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
<summary><b>Cấu trúc thư mục & Tương thích Upstream</b></summary>

Nexus Kit chạy **độc lập hoàn toàn** đồng thời tương thích 100% với [Spec Kit](https://github.com/github/spec-kit) (`.specify/`) và [Agent Skills](https://github.com/anthropics/agent-skills) (`.agents/skills/*/SKILL.md`).

```text
nexus-kit/
├── .specify/                         # Constitution, config.json, templates & các file Spec
├── .agents/skills/                   # sdd-planner, sdd-coder, sdd-verifier (SKILL.md)
├── .agents/hooks.json                # Runtime hooks cho Antigravity (cài cục bộ)
├── .claude/settings.json             # Runtime hooks cho Claude Code (cài cục bộ)
├── .cursor/hooks.json                # Runtime hooks cho Cursor (cài cục bộ)
├── AGENTS.md / CLAUDE.md / ...       # IDE adapters đã xác thực cho 6 AI IDE
├── action.yml                        # GitHub Action dùng lại (Nexus Kit Guard)
├── create-nexus-kit/                 # Gói CLI npm (0 dependency)
└── docs/assets/                      # Hình ảnh & kịch bản demo
```

</details>

---

## Giấy phép & Quản trị

- **Giấy phép:** [MIT License](LICENSE) © 2026 [Tran Huu Quyet](https://github.com/TranHuuQuyet).
- **Chuẩn tương thích:** [Spec Kit](https://github.com/github/spec-kit) và [Agent Skills](https://github.com/anthropics/agent-skills).
- **Miễn trừ trách nhiệm:** Phần mềm được cung cấp nguyên trạng ("AS IS"). Người dùng chịu trách nhiệm đánh giá, kiểm thử và phê duyệt toàn bộ mã nguồn do AI tạo ra trước khi triển khai production.
