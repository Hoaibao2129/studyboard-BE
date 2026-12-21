---
status: done          # awaiting-spec | awaiting-tasks | awaiting-code | implementing | done
version: 1
---
# Board ôn tập — tạo & danh sách (boards)

Tham chiếu FE: `FE/Study_board/docs/specs/boards/spec.md` (SCR-02 danh sách board, SCR-03 tạo board). API khớp type `BoardSummary`, `Board`, `CreateBoardBody` của FE.

## Mục tiêu & phạm vi
Trong: tạo board (board trống hoặc sao chép lộ trình Backend 33 thẻ), danh sách board của user kèm tìm theo tên.
Ngoài: xem chi tiết / sửa / xoá board, thẻ (CRUD), hoạt động gần đây, thêm / sửa cột, chia sẻ board cho người khác, phân trang danh sách.

## Role
Chưa phân role. User đã đăng nhập (guard của spec `auth`) chỉ thấy board mình là thành viên; người tạo là `owner`.

## Yêu cầu
- **FR-01** Tạo board: tên, mô tả, màu nền, nhãn, mẫu bắt đầu → trả board vừa tạo.
- **FR-02** Mẫu `backend_roadmap` tạo sẵn 33 thẻ của lộ trình Backend trong cột "Cần ôn".
- **FR-03** Danh sách board của user, mới cập nhật lên đầu, mỗi board có số thẻ và % đã nắm.
- **FR-04** Tìm board theo tên (`?q=`, không phân biệt hoa thường, khớp một phần).

## Luật nghiệp vụ
- **BR-01** Tên 1–100 ký tự (trim). Mô tả ≤ 300 ký tự, mặc định rỗng. Màu thuộc `BoardColor`, mặc định `blue`. Nhãn 0–10, tên 1–30 ký tự, màu thuộc `LabelColor`. Mẫu thuộc `BoardTemplate`, mặc định `empty`.
- **BR-02** Board mới luôn có 4 cột cố định theo thứ tự: `todo` Cần ôn · `learning` Đang ôn · `review` Cần ôn lại · `mastered` Đã nắm chắc (`is_done`).
- **BR-03** Người tạo là owner và là thành viên duy nhất.
- **BR-04** % đã nắm = số mục checklist đã tick / tổng mục của board, làm tròn tới số nguyên; board không có mục nào → 0.
- **BR-05** Board đã xoá mềm không xuất hiện trong danh sách.

## Acceptance criteria
- **AC-BRD-01** (FR-01, BR-01, BR-02, BR-03) Given đã đăng nhập, When `POST /boards` `{ title: "System Design", color: "green", labels: [{ name: "Cache", color: "teal" }] }`, Then 201 trả `{ _id, title, description: "", color: "green", labels: [{ _id, name, color }], progress: { done: 0, total: 0 }, createdAt, updatedAt }`; DB có 4 cột mặc định và user là owner.
- **AC-BRD-02** (FR-01, BR-01) Tên trống / > 100 ký tự, mô tả > 300, màu ngoài enum, > 10 nhãn, tên nhãn trống → 400 `VALIDATION_FAILED` với `details` đúng `field` (vd `title`, `labels.0.name`).
- **AC-BRD-03** (FR-02) `template: "backend_roadmap"` → board có 33 thẻ ở cột `todo`, đúng tiêu đề / ưu tiên / checklist của lộ trình; response `progress.total` = tổng số mục checklist (`done` = 0).
- **AC-BRD-04** (FR-01, FR-03) Chưa đăng nhập gọi `POST /boards` hoặc `GET /boards` → 401 `UNAUTHORIZED`.
- **AC-BRD-05** (FR-03, BR-04, BR-05) Given user có 2 board (1 board 160 mục, đã tick 19), When `GET /boards`, Then 200 trả mảng `{ _id, title, color, cardCount, masteredPercent }` sắp theo `updatedAt` giảm dần, board kia có `masteredPercent: 12`; không thấy board của user khác hay board đã xoá.
- **AC-BRD-06** (FR-03) User chưa có board → 200 `[]`.
- **AC-BRD-07** (FR-04) `GET /boards?q=SYSTEM` → chỉ board có tên chứa "system"; ký tự đặc biệt regex trong `q` (vd `.*`) được hiểu là chữ thường, không phải pattern.

## Quyết định (Claude tự đưa ra)
- **Khớp hợp đồng FE** (đã chốt): API dùng camelCase và `title`; DB giữ snake_case và `name`, map ở service. Màu board / nhãn lưu bằng key enum (`BoardColor`, `LabelColor`) thay vì mã hex → sửa schema `boards` (DB chưa có dữ liệu). FE giữ bảng mã màu.
- 4 cột mặc định dùng key của FE (`todo/learning/review/mastered`) thay cho `todo/doing/review/done` trong design DB.
- **Dữ liệu mẫu lộ trình:** chuyển `seed/backend-roadmap.json` vào `src/modules/boards/templates/backend-roadmap.json` (cấu hình `nest-cli` copy sang `dist`), dùng chung cho API tạo board và script `seed:roadmap`. Sửa file cho khớp schema mới: cột theo key FE, màu board/nhãn đổi sang key enum (js→red, node→green, mongo→blue, api→yellow, async→teal, arch→pink, more→gray, case→gray).
- **Thẻ từ mẫu không gắn nhãn** khi tạo qua API (giống mock FE): nhãn của board là nhãn user nhập ở form. Script seed vẫn tạo board kèm 8 nhãn của lộ trình.
- Tạo board + thẻ không dùng transaction (cần replica set): ghi thẻ lỗi thì xoá board vừa tạo rồi trả lỗi.
- `BoardsService` gọi `CardsService` (module `cards` export service) để tạo thẻ — phụ thuộc 1 chiều boards → cards.
- Danh sách không phân trang (FE nhận mảng) — đọc `stats` đã denormalize, không đếm thẻ.
- Tìm theo tên bằng regex đã escape, không dùng text index (text index của `cards` chỉ cho thẻ).
- `POST /boards` trả `Board` đầy đủ (FE chuyển thẳng sang trang board mới).

## Lịch sử
- v1 2026-12-21: bản đầu
