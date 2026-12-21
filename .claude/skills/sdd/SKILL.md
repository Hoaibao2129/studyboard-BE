---
name: sdd
description: Quy trình làm tính năng theo spec — một lệnh duy nhất. Dùng khi người dùng muốn làm tính năng mới, đổi nghiệp vụ tính năng đã có, sửa bug, hoặc duyệt / góp ý spec, tasks. Thay cho superpowers:brainstorming khi làm tính năng.
argument-hint: "<mô tả yêu cầu> | duyệt | <góp ý> | tiếp | status"
---

# /sdd

Yêu cầu: **$ARGUMENTS**

Spec lưu ở `docs/specs/<feature>/` (`feature` = slug tiếng Anh, vd `boards`). Code tuân thủ `docs/convention-code.md`.

## 1. Chọn việc

Đọc `status` trong frontmatter `spec.md` của feature liên quan (`ls docs/specs`), rồi:

| Tình huống | Làm |
|---|---|
| Rỗng / `status` | Liệt kê feature + status, không sửa gì |
| Đang chờ duyệt + người dùng duyệt ("duyệt", "ok", "chốt") | Qua gate, làm bước kế tiếp |
| Đang chờ duyệt + góp ý | Sửa file tương ứng, trình duyệt lại |
| `tiếp` | Làm tiếp bước dở |
| Yêu cầu mới | Bước A |
| Đổi nghiệp vụ feature đã `done` | Bước A, chế độ **đổi nghiệp vụ** |
| Bug (code sai so với spec) | Viết test tái hiện → sửa → verify. Không đổi spec. Không có gate |
| Không rõ | Hỏi đúng 1 câu |

## 2. Các bước

```
A. spec + design  ──🚦 G1──►  B. tasks  ──🚦 G2──►  C. overview (chat)  ──🚦 G3──►  D. code hết  ──►  E. kiểm & báo
```

**🚦 Gate là của người.** Chỉ lời duyệt rõ ràng trong tin nhắn người dùng mới qua gate. Không tự duyệt.

### A. Spec + design → `spec.md`, `plan.md` (phần Design)
- Đọc `CLAUDE.md`, convention, spec các feature liên quan, code liên quan.
- Điểm nhỏ → tự quyết, ghi vào "Quyết định". Điểm lớn (phạm vi, dữ liệu, quyền) → gom ≤ 5 câu hỏi một lần, có phương án đề xuất.
- **Đổi nghiệp vụ:** trước khi sửa, chép `spec.md` + `plan.md` hiện tại vào `history/v<N>-spec.md`, `history/v<N>-plan.md`; tăng `version`; ghi mục "Thay đổi so với v<N>" ở đầu spec. Không sửa file trong `history/`.
- `status: awaiting-spec` → **G1**: tóm tắt phạm vi, endpoint, quyết định đã tự đưa ra.

### B. Tasks → `plan.md` (phần Tasks)
- Thứ tự tầng: enum/ErrorCode → schema → repository → Zod DTO → service (test trước) → controller → module → e2e. Hạ tầng dùng chung còn thiếu (BaseRepository, AppException, filter…) xếp đầu.
- Mỗi task: việc, file, AC liên quan. Mọi AC phải nằm trong ít nhất 1 task.
- `status: awaiting-tasks` → **G2**.

### C. Overview — chỉ in ra chat
- File tạo / sửa, package mới, biến env mới, ảnh hưởng dữ liệu / API cũ.
- `status: awaiting-code` → **G3**.

### D. Code
- `status: implementing`. Đọc lại convention. Làm **hết** các task, mỗi task: test trước → code → test xanh → tick `[x]` trong `plan.md`.
- Tên test bắt đầu bằng tag AC: `it('[AC-BRD-01] ...')`.
- Spec thiếu / mâu thuẫn → không tự đổi nghiệp vụ; ghi vào "Vấn đề" trong `plan.md`, làm tiếp task khác.
- **Không commit.** Code để ở working tree.

### E. Kiểm & báo
1. `npm run lint && npx tsc --noEmit -p tsconfig.json && npm test && npm run build` (e2e nếu `.env` có `MONGODB_URI`).
2. Mọi `AC-xxx` trong spec có test: `grep -rn "\[AC-" src test`.
3. Rà file đã đổi theo convention: đúng tầng, enum thay chuỗi, `AppException`, Zod schema, import `.js`, phụ thuộc 1 chiều.
4. Lệch phía code → tự sửa, lặp lại (tối đa 3 vòng). Lệch phía spec → báo người dùng, không tự sửa spec.
5. Đạt → `status: done`. Báo: kết quả kiểm tra, file đã thay đổi, "Vấn đề" còn lại.

## 3. Mẫu file

`docs/specs/<feature>/spec.md`
```md
---
status: awaiting-spec   # awaiting-spec | awaiting-tasks | awaiting-code | implementing | done
version: 1
---
# <Tên tính năng>

## Mục tiêu & phạm vi
Trong: … · Ngoài: …

## Role
`Role.Admin`: … · `Role.User`: …

## Yêu cầu
- **FR-01** …

## Luật nghiệp vụ
- **BR-01** …

## Acceptance criteria
- **AC-<MOD>-01** (FR-01) Given … When … Then …
- **AC-<MOD>-02** (FR-01) lỗi: …

## Quyết định (Claude tự đưa ra)
- …

## Lịch sử
- v1 <ngày>: bản đầu
```

`docs/specs/<feature>/plan.md`
```md
# Plan — <Tên tính năng> (v<N>)

## Design
- Module: `src/modules/<feature>/` · phụ thuộc: …
- Schema `<collection>`: field · kiểu · required · index
- Enum: …
- Endpoint: `METHOD /path` · guard/role · input Zod · response · ErrorCode · AC
- ErrorCode mới: code · HTTP · message

## Tasks
- [ ] T1 … (file · AC)

## Vấn đề
- …
```

ID không tái sử dụng. Bỏ một mục ở version sau → giữ dòng, ~~gạch ngang~~ + `(bỏ ở vN)`.
