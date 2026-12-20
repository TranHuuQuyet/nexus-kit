<p align="center">
  <img src="docs/assets/logo.svg" alt="nexus-kit" width="160" />
</p>

<h1 align="center">nexus-kit</h1>

<p align="center">
  Cổng kiểm soát ghi mã nguồn theo đặc tả (Spec-Driven) cho AI coding agents.
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/create-nexus-kit"><img src="https://img.shields.io/npm/v/create-nexus-kit.svg" alt="npm version" /></a>
  <a href="https://github.com/TranHuuQuyet/nexus-kit/actions/workflows/ci.yml"><img src="https://github.com/TranHuuQuyet/nexus-kit/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="MIT License" /></a>
  <a href="create-nexus-kit/package.json"><img src="https://img.shields.io/badge/node-%3E%3D18-brightgreen.svg" alt="Node >= 18" /></a>
  <a href="create-nexus-kit/package.json"><img src="https://img.shields.io/badge/dependencies-0-lightgrey.svg" alt="Zero Dependencies" /></a>
</p>

<p align="center">
  <a href="README.md">English</a> · <b>Tiếng Việt</b>
</p>

---

Các file hướng dẫn dạng Markdown (`AGENTS.md`, `CLAUDE.md`, `.cursorrules`) chỉ mang tính khuyến nghị; trong phiên làm việc dài, AI agent vẫn thường bỏ qua hoặc sửa sang file ngoài phạm vi.

`nexus-kit` áp dụng quy trình viết đặc tả trước khi viết code ở tầng kỹ thuật. Mã nguồn nằm trong các thư mục được bảo vệ không thể bị chỉnh sửa, commit hay merge nếu chưa có bản đặc tả đang hoạt động trong `.specify/tasks/` khớp đường dẫn và mang dấu băm SHA-256 do con người phê duyệt.

<p align="center">
  <img src="docs/assets/demo.gif" alt="nexus-kit runtime hook chặn ghi file chưa có spec, phê duyệt SHA-256 và bảng trạng thái" width="88%" />
</p>

## Cài đặt

Yêu cầu Node.js `>=18`. Không sử dụng thư viện bên thứ ba.

```bash
# Dự án mới
npx create-nexus-kit@latest my-app --preset nextjs --with-hooks --with-agent-hooks

# Dự án có sẵn (mặc định bỏ qua các file đã tồn tại)
npx create-nexus-kit@latest . --with-hooks --with-agent-hooks
```

<details>
<summary>Cài global & Shell script</summary>

```bash
# Cài global để dùng lệnh ngắn `nexus-kit`
npm install -g create-nexus-kit
nexus-kit init-hooks
nexus-kit init-agent-hooks

# Cài bằng shell script (không cần Node.js trước để tạo cấu trúc)
curl -sL https://raw.githubusercontent.com/TranHuuQuyet/nexus-kit/main/create-nexus-kit/install.sh | bash -s -- --with-hooks --with-agent-hooks
```

</details>

## Cơ chế hoạt động

Hệ thống dùng chung một bộ khớp đường dẫn và quy tắc cấp quyền ghi tại 4 điểm:

1. **Runtime hooks (`hook-gate`)**: Gắn vào sự kiện `PreToolUse` và `Stop` trên Antigravity, Claude Code và Cursor. Chạy offline dưới 50ms. Chặn ghi vào thư mục được bảo vệ khi chưa có spec hợp lệ, chặn sửa `.specify/config.json` / `.specify/constitution.md` / file cấu hình hook / `.git/**`, và chặn các lệnh shell lách cổng (`git commit --no-verify`, `core.hooksPath`, `nexus-kit --approve`).
2. **Git pre-commit (`init-hooks`)**: Đối chiếu các file đã stage với spec đang mở, kiểm tra mã băm SHA-256, và từ chối việc chạm lại, hạ trạng thái hoặc sao chép mã băm từ các spec đã đóng trong `HEAD`.
3. **MCP server (`mcp`)**: Cung cấp các tool đọc/kiểm tra/kiểm toán qua `stdio` để agent tra cứu constitution, kiểm tra quyền ghi và chạy audit. Hành động duyệt spec cố tình không mở qua MCP.
4. **CI pull request gate (`guard`)**: Kiểm tra diff của PR so với nhánh gốc, phát hiện hành vi thu hẹp `guardedPaths` trong `.specify/config.json`, và xuất báo cáo Markdown vào `$GITHUB_STEP_SUMMARY` hoặc bình luận PR.

### Quyền ghi theo vòng đời Spec (Active Spec Lease)

Một bản spec chỉ cấp quyền ghi cho `Target Path` khi có trạng thái `Approved` hoặc `In Progress` và nội dung khớp `Approved-Hash`. Khi chuyển sang `Completed` hoặc `Superseded`, quyền ghi tự động đóng. Để mở lại spec đã đóng, cần tăng `Version`, đặt `Approved-Hash` về `Pending` và chạy lại `--approve`.

## Quy trình sử dụng

```text
1. Lập spec (/sdd-planner)  ->  Tạo .specify/tasks/001-feature-spec.md
2. Phê duyệt (con người)    ->  nexus-kit --approve .specify/tasks/001-feature-spec.md
3. Triển khai               ->  Agent sửa file trong Target Path và viết test
4. Nghiệm thu               ->  Đánh dấu AC [x], đặt Status: Completed, chạy nexus-kit --doctor
```

Các lệnh dùng hằng ngày:

```bash
nexus-kit --approve .specify/tasks/001-feature-spec.md   # Đóng dấu SHA-256 (chỉ con người)
nexus-kit --verify-spec .specify/tasks/001-feature-spec.md
nexus-kit board                                          # Xem bảng trạng thái spec (hỗ trợ --json)
nexus-kit --doctor                                       # Kiểm tra spec, mã băm, skills, adapters, hooks
```

File test (`*.test.*`, `*.spec.*`, `tests/**`) mặc định vẫn được sửa (`allowTestEdits: true`) để thuận tiện cho TDD. Với các bản vá khẩn cấp, con người có thể thêm `[skip-spec]` vào nội dung commit.

## Cấu hình

Mặc định các thư mục mã nguồn phổ biến (`src/`, `lib/`, `app/`, `packages/`...) được bảo vệ và hỗ trợ glob tuyến tính (`*`, `**`). Có thể tùy chỉnh trong `.specify/config.json`:

```json
{
  "guardedPaths": ["src/**", "app/**", "packages/*/src/**"],
  "allowTestEdits": true
}
```

Hoặc khai báo trong `.specify/constitution.md`:

```markdown
- **GUARDED PATHS:** `src/**`, `packages/*/src/**`
```

## Hỗ trợ IDE

| Môi trường | File luật | Skills | Runtime hooks | MCP |
| :--- | :--- | :---: | :---: | :---: |
| Antigravity | `AGENTS.md` | `.agents/skills/` | `.agents/hooks.json` | Có |
| Claude Code | `CLAUDE.md` | `.agents/skills/` | `.claude/settings.json` | Có |
| Cursor | `.cursor/rules/nexus-kit.mdc` | `.agents/skills/` | `.cursor/hooks.json` | Có |
| Windsurf | `.windsurfrules` | `.agents/skills/` | — | Có |
| Cline / Roo Code | `.clinerules` | `.agents/skills/` | — | Có |
| GitHub Copilot | `.github/copilot-instructions.md` | `.agents/skills/` | — | — |

## MCP server

Thêm vào `.cursor/mcp.json`, Claude Desktop (`claude_desktop_config.json`), hoặc cấu hình MCP của Antigravity:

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

- **Tools**: `nexus_check_constitution`, `nexus_get_specs`, `nexus_verify_spec`, `nexus_check_write_lease`, `nexus_audit_compliance`, `nexus_create_spec`, `nexus_doctor`
- **Resources**: `nexus://constitution`, `nexus://specs`, `nexus://board`
- **Prompts**: `sdd_plan`, `sdd_implement`, `sdd_verify`

## GitHub Action

```yaml
name: Nexus Kit Guard
on: [pull_request]
jobs:
  spec-guard:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - uses: TranHuuQuyet/nexus-kit@v2.6.2
        with:
          strict: 'true'
          comment-pr: 'true'
```

## Tham chiếu CLI

<details>
<summary>Danh sách lệnh, cờ và presets</summary>

```bash
nexus-kit [dir] [--preset nextjs|fastapi|nestjs|react|node] [--with-hooks] [--with-agent-hooks] [--force]
nexus-kit init-hooks [dir] [--force]
nexus-kit init-agent-hooks [dir] [--harness all|antigravity|claude|cursor] [--force]
nexus-kit hook-gate [dir] [--harness auto|antigravity|claude|cursor] [--event auto|PreToolUse|Stop]
nexus-kit --approve <spec-file>
nexus-kit --verify-spec <spec-file>
nexus-kit board [--json]
nexus-kit guard [dir] [--base origin/main] [--strict] [--warn-only] [--json]
nexus-kit mcp
nexus-kit --doctor [dir]
```

Presets có sẵn (`--preset`): `nextjs`, `fastapi`, `nestjs`, `react`, `node`.

Tương thích với [Spec Kit](https://github.com/github/spec-kit) (`.specify/`) và [Agent Skills](https://github.com/anthropics/agent-skills) (`.agents/skills/*/SKILL.md`), chạy độc lập không cần clone hai repo trên.

</details>

## Giấy phép

[MIT](LICENSE) © 2026 [Tran Huu Quyet](https://github.com/TranHuuQuyet)
