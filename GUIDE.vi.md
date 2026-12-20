# Hướng dẫn sử dụng Nexus Kit (Dự án mới & Dự án có sẵn)

<p align="center">
  <a href="GUIDE.md">English</a> · <b>Tiếng Việt</b>
</p>

Tài liệu này hướng dẫn cài đặt và vận hành `nexus-kit` cho 2 kịch bản thực tế:
- **Nhánh A (Dự án mới — Greenfield):** Khởi tạo từ đầu chưa có file.
- **Nhánh B (Dự án đang chạy — Brownfield):** Đã có mã nguồn, `README.md`, `.gitignore`, hoặc cấu trúc thư mục riêng (ví dụ monorepo).

> **Yêu cầu:** Node.js `>=18`. Có thể cài global bằng `npm install -g create-nexus-kit` để dùng lệnh ngắn `nexus-kit` thay cho `npx create-nexus-kit@latest`.

---

## 1. So sánh nhanh

| Hạng mục | Nhánh A: Dự án mới | Nhánh B: Dự án có sẵn |
| :--- | :--- | :--- |
| **Thư mục chạy lệnh** | Thư mục cha (ví dụ `~/projects`) | Thư mục gốc của dự án hiện tại |
| **Lệnh khởi tạo** | `npx create-nexus-kit@latest my-app --preset nextjs --with-hooks --with-agent-hooks` | `npx create-nexus-kit@latest . --with-hooks --with-agent-hooks` *(bắt buộc có dấu `.`)* |
| **Ảnh hưởng file cũ** | Tạo mới toàn bộ | Mặc định bỏ qua file có sẵn (`[SKIPPED]`). Chỉ ghi đè khi truyền `--force` |
| **Thư mục bảo vệ** | Mặc định (`src/`, `lib/`, `app/`, `packages/`...) | Cấu hình đường dẫn thực tế trong `.specify/config.json` (`guardedPaths`) |
| **IDE adapters** | Tạo đủ 6 adapter (Antigravity, Claude Code, Cursor, Windsurf, Cline, Copilot) | Bỏ qua file luật đã tồn tại; tự bổ sung tham chiếu `.specify/constitution.md` và `.agents/skills/` |
| **Runtime & Git hooks** | Cài sẵn qua `--with-hooks --with-agent-hooks` | Cài thêm bất cứ lúc nào bằng `init-hooks` và `init-agent-hooks` |
| **Spec đầu tiên** | Lập spec cho tính năng đầu tiên | Lập spec cho các task sắp làm; không cần viết bù cho code cũ đã ổn định |

---

## 2. Cài đặt theo từng kịch bản

### Nhánh A: Dự án mới

1. **Khởi tạo kèm preset và hooks:**
   ```bash
   cd ~/projects
   npx create-nexus-kit@latest my-app --preset nextjs --with-hooks --with-agent-hooks
   cd my-app
   ```
   Các preset hỗ trợ (`--preset`): `nextjs`, `fastapi`, `nestjs`, `react`, `node`.

   Lệnh này tạo ra:
   - `.specify/` (`constitution.md`, `templates/spec-template.md`, `tasks/`)
   - `.agents/skills/` (`sdd-planner`, `sdd-coder`, `sdd-verifier`)
   - 6 IDE adapters (`AGENTS.md`, `CLAUDE.md`, `.cursor/rules/nexus-kit.mdc`, `.windsurfrules`, `.clinerules`, `.github/copilot-instructions.md`)
   - Git pre-commit hook (`.git/hooks/pre-commit`, nếu đã `git init`) và runtime hooks (`.agents/hooks.json`, `.claude/settings.json`, `.cursor/hooks.json`)

2. **Kiểm tra cấu trúc:**
   ```bash
   npx create-nexus-kit@latest --doctor
   ```
   Kết quả chuẩn: `0 failed`.

### Nhánh B: Dự án đang chạy

1. **Chạy khởi tạo ngay tại thư mục gốc dự án (có dấu `.` ở cuối):**
   ```bash
   cd /duong-dan/toi/du-an
   npx create-nexus-kit@latest . --with-hooks --with-agent-hooks
   ```
   Nếu quên dấu `.`, CLI sẽ tạo thư mục con `nexus-kit-app/` thay vì cài vào thư mục gốc. Các file có sẵn (`README.md`, `.gitignore`...) được giữ nguyên trừ khi bạn truyền `--force`.

2. **Cấu hình Tech Stack và đường dẫn được bảo vệ (`guardedPaths`):**
   - Sửa dòng 4 trong `.specify/constitution.md` theo tech stack của dự án.
   - Nếu dự án không dùng `src/` hoặc là monorepo, tạo file `.specify/config.json`:
     ```json
     {
       "guardedPaths": ["frontend/src/**", "backend/**", "packages/*/src/**"],
       "allowTestEdits": true
     }
     ```
   - Hoặc khai báo `- **GUARDED PATHS:** \`frontend/src/**\`, \`backend/**\`` trong `.specify/constitution.md`.

3. **Kiểm tra tích hợp:**
   ```bash
   npx create-nexus-kit@latest --doctor
   ```
   Nếu `--doctor` cảnh báo file `AGENTS.md` hoặc `CLAUDE.md` có sẵn chưa nhắc tới `.specify/constitution.md` và `.agents/skills/`, hãy bổ sung tham chiếu vào file đó.

---

## 3. Quy trình 4 bước hằng ngày

```text
1. Lập spec (/sdd-planner)  ->  2. Phê duyệt (--approve)  ->  3. Code (/sdd-coder)  ->  4. Kiểm toán (/sdd-verifier)
```

### Bước 1: Lập đặc tả (`sdd-planner`)
Nhắn trong AI IDE:
> *"Dùng `sdd-planner` để lập spec cho [mô tả tính năng/thay đổi]. Chưa viết code."*

Agent đọc `.specify/constitution.md`, hỏi làm rõ yêu cầu, khóa `Target Path`, `In-Scope` / `Out-of-Scope`, NFRs và các tiêu chí nghiệm thu (`AC-1`..`AC-N`), rồi lưu vào `.specify/tasks/001-feature-spec.md` (`Status: Draft`).

### Bước 2: Con người rà soát & phê duyệt (`--approve`)
Đọc lại file spec rồi khóa dấu băm SHA-256 trên terminal (AI không thể tự duyệt):
```bash
npx create-nexus-kit@latest --approve .specify/tasks/001-feature-spec.md
# Hoặc ghi rõ tên người duyệt:
npx create-nexus-kit@latest --approve .specify/tasks/001-feature-spec.md --by "Ten Cua Ban"
```
Bước này mở **Active Spec Lease**, cấp quyền ghi đúng trong phạm vi `Target Path`.

### Bước 3: Triển khai & Kiểm thử (`sdd-coder`)
Nhắn trong AI IDE:
> *"Triển khai spec `.specify/tasks/001-feature-spec.md`."*

Agent chạy `--verify-spec`, viết test theo TDD Red-Green-Refactor và chỉ sửa file nằm trong `Target Path`. Runtime hooks (`hook-gate`) sẽ chặn nếu agent sửa sang file được bảo vệ ngoài phạm vi spec.

### Bước 4: Nghiệm thu & Đóng task (`sdd-verifier`)
Nhắn trong AI IDE:
> *"Dùng `sdd-verifier` kiểm toán và đóng `.specify/tasks/001-feature-spec.md`."*

Verifier kiểm tra git diff scope, phát hiện test giả, đánh dấu `- [x]` cho từng AC đã đạt, đổi `Status: Completed`, rồi chạy `--doctor` và `board`. Khi chuyển sang `Completed`, quyền ghi tự động đóng lại (đánh dấu `[x]` và đổi `Status` không làm sai lệch `Approved-Hash`).

---

## 4. Quản lý thay đổi yêu cầu giữa chừng (Change Management)

Nếu yêu cầu thay đổi sau khi đã `--approve`:
1. Không sửa trực tiếp nội dung spec rồi code tiếp (`hook-gate` và `pre-commit` sẽ báo `Spec drift detected!`).
2. Yêu cầu `sdd-planner` tăng `Version` (ví dụ `1.0.0` -> `1.1.0`), ghi vào `## Change Log`, đưa `Status` về `In Review` và `Approved-Hash` về `Pending`.
3. Rà soát và chạy lại `npx create-nexus-kit@latest --approve <spec-file>` trước khi tiếp tục code.

---

## 5. Tích hợp mở rộng

- **Bảng trạng thái Spec:** `npx create-nexus-kit@latest board` (thêm `--json` khi dùng trong script).
- **MCP Server:** Khai báo `"command": "npx", "args": ["create-nexus-kit@latest", "mcp"]` trong `.cursor/mcp.json` hoặc Claude Desktop để mở 7 tool đọc/kiểm tra/audit.
- **CI Pull Request Gate:** Chạy `npx create-nexus-kit@latest guard --base origin/main --strict` hoặc dùng GitHub Action `TranHuuQuyet/nexus-kit@v2.6.2`.
- **Hotfix khẩn cấp (con người cho phép):** Thêm `[skip-spec]` vào nội dung commit.

---

## 6. Xử lý lỗi thường gặp

| Triệu chứng | Nguyên nhân | Cách khắc phục |
| :--- | :--- | :--- |
| `--doctor` báo thiếu file ngay sau khi cài | Quên dấu `.` khi cài vào dự án cũ, tạo nhầm thư mục `nexus-kit-app/` | Chạy `npx create-nexus-kit@latest .`, chuyển cấu hình từ `nexus-kit-app/.specify/` ra ngoài rồi `rm -rf nexus-kit-app` |
| Runtime hook chặn sửa file dù trước đây từng có spec | Spec cũ đã `Completed` hoặc `Superseded` (quyền ghi đã tự đóng) | Tạo và `--approve` một spec mới phủ đường dẫn đó, hoặc tăng `Version` theo quy trình Change Management |
| `[WARN] TECH STACK placeholder is unconfigured` | Dòng 4 của `.specify/constitution.md` vẫn là placeholder mặc định | Điền tech stack thật vào `.specify/constitution.md` (hoặc dùng `--preset`) rồi chạy lại `--doctor` |
| `Spec drift detected!` từ `--verify-spec` hoặc `pre-commit` | Nội dung spec bị sửa sau khi đã `--approve` | Kiểm tra lại thay đổi; nếu chủ đích thay đổi thì chạy lại `npx create-nexus-kit@latest --approve <spec-file>` |
| Không thấy skills trong menu IDE | Mở nhầm thư mục gốc hoặc phiên chat mở trước lúc cài | Mở đúng thư mục gốc chứa `.agents/skills/` và tạo cuộc trò chuyện mới |
