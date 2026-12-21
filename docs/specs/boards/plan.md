# Plan — Board ôn tập: tạo & danh sách (v1)

## Design
- Module: `src/modules/boards/` (controller, service, mapper, dto) · phụ thuộc: `CardsModule` (service), guard `JwtAuthGuard` ở `common/`.
- Module `src/modules/cards/`: thêm `CardsService.createManyForBoard` (export) — chỉ method cần cho mẫu lộ trình.
- Cần hạ tầng của `docs/specs/auth/plan.md` (ErrorCode, AppException, filter, guard, `@CurrentUser`) — làm sau auth.

### Schema `boards` (sửa)
| Field | Trước | Sau |
|---|---|---|
| `color` | string hex, null | `BoardColor`, required, default `blue` |
| `labels[].color` | string hex | `LabelColor`, required |
| `labels[].name` | 1–50 | 1–30 |
| `description` | string ≤ 1000, null | string ≤ 300, default `''` |

Index giữ nguyên `{ "members.user_id": 1, deleted_at: 1, updated_at: -1 }`.

### Enum (`modules/boards/enums/`)
- `BoardColor`: blue · green · orange · red · pink · gray
- `LabelColor`: red · green · blue · yellow · teal · pink · gray
- `BoardTemplate`: `empty` · `backend_roadmap`
- `DefaultColumnKey`: todo · learning · review · mastered (+ hằng `DEFAULT_BOARD_COLUMNS` có tên tiếng Việt, `is_done`)

### Endpoint
| Method / path | Guard | Input (Zod) | Response | ErrorCode | AC |
|---|---|---|---|---|---|
| `POST /boards` | JWT | body `CreateBoardSchema` | 201 `BoardResponse` | `VALIDATION_FAILED`, `UNAUTHORIZED` | 01–04 |
| `GET /boards` | JWT | query `{ q?: string (trim, ≤ 100) }` | 200 `BoardSummaryResponse[]` | `UNAUTHORIZED` | 04–07 |

- `CreateBoardSchema = { title: 1–100 trim, description?: ≤ 300 trim (default ''), color?: BoardColor (default blue), labels?: [{ name 1–30 trim, color: LabelColor }] ≤ 10 (default []), template?: BoardTemplate (default empty) }`
- `BoardResponse = { _id, title, description, color, labels: [{ _id, name, color }], progress: { done, total }, createdAt, updatedAt }`
- `BoardSummaryResponse = { _id, title, color, cardCount, masteredPercent }`

### Luồng tạo board
1. `BoardsService.create(userId, dto)` dựng document: 4 cột mặc định, `members: [{ user_id, role: owner }]`, labels có `_id` mới.
2. Template `backend_roadmap`: lấy thẻ từ `templates/backend-roadmap.json` (đọc 1 lần, cache) → `stats` board tính sẵn (`card_count`, `checklist_total`).
3. `BoardsRepository.create(board)` → nếu có thẻ: `CardsService.createManyForBoard(boardId, userId, items)`; lỗi → `BoardsRepository.deleteById` rồi ném lại lỗi.
4. Map sang `BoardResponse`.

### Repository method thêm
- `BoardsRepository.findByMember(userId, keyword?)` — `members.user_id`, regex escape trên `name`, sort `updated_at: -1`.
- `CardsRepository` — dùng `createMany` của base, không thêm method.

### ErrorCode mới
Không có (dùng `VALIDATION_FAILED`, `UNAUTHORIZED` của hạ tầng chung).

### File khác
- `seed/backend-roadmap.json` → chuyển tới `src/modules/boards/templates/backend-roadmap.json`, sửa cột + màu.
- `src/scripts/seed-roadmap/*` — đọc file mới, Zod dùng `BoardColor` / `LabelColor`, cột theo key FE; spec test cập nhật.
- `nest-cli.json` — `compilerOptions.assets: ["modules/boards/templates/*.json"]`.

## Tasks
Làm sau T0–T3 của `docs/specs/auth/plan.md`.

- [x] B1 Enum: `boards/enums/board-color.enum.ts`, `label-color.enum.ts`, `board-template.enum.ts`, `default-column-key.enum.ts`; `boards/boards.constants.ts` (`DEFAULT_BOARD_COLUMNS`, `BOARD_LABEL_MAX`…) · (AC-BRD-01, 02)
- [x] B2 Sửa schema `boards` (color / labels.color enum, label name ≤ 30, description ≤ 300 default '') + cập nhật `board.schema.spec.ts` · (AC-BRD-01, 02)
- [x] B3 Dữ liệu mẫu: chuyển `seed/backend-roadmap.json` → `src/modules/boards/templates/backend-roadmap.json` (cột key FE, màu enum); `nest-cli.json` assets; `boards/templates/backend-roadmap.template.ts` (đọc + Zod validate + cache, trả danh sách thẻ mẫu) + test 33 thẻ; sửa `src/scripts/seed-roadmap/*` + spec theo file / enum mới; bỏ thư mục `seed/` · (AC-BRD-03)
- [x] B4 Cards: `CardsService.createManyForBoard(boardId, userId, items)` (dựng thẻ: position 1024…, checklist todo, stats) + test; `CardsModule` export service · (AC-BRD-03)
- [x] B5 `BoardsRepository.findByMember(userId, keyword?)` (escape regex) + test escape helper `common/utils/escape-regex.ts` · (AC-BRD-05, 07)
- [x] B6 DTO: `dto/create-board.dto.ts`, `dto/list-boards-query.dto.ts` (Zod) + test schema · (AC-BRD-02)
- [x] B7 `boards.mapper.ts` (`toBoardResponse`, `toBoardSummary` — % làm tròn, 0 khi không có mục) + test · (AC-BRD-01, 05)
- [x] B8 `BoardsService` — test trước: tạo board trống (4 cột, owner), template 33 thẻ + stats, lỗi tạo thẻ → xoá board, list + q · (AC-BRD-01, 03, 05, 06, 07)
- [x] B9 `BoardsController` (`@UseGuards(JwtAuthGuard)`, Swagger) + test controller; `BoardsModule` import `CardsModule` · (AC-BRD-01, 02, 04, 05)

## Vấn đề
- FE: `BoardSummary`/`Board` đã khớp; `Board.description` FE là `string` (BE trả `''` thay vì null). Không có thay đổi FE bắt buộc cho 2 endpoint này.
- Phát sinh khi code: phần dựng document thẻ tách thành `cards/card-builder.ts` (`buildNewCards`), dùng chung cho `CardsService` và script `seed:roadmap`; schema validate file lộ trình chuyển từ `scripts/` sang `boards/templates/roadmap-template.schema.ts`.
