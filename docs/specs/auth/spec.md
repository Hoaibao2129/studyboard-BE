---
status: done          # awaiting-spec | awaiting-tasks | awaiting-code | implementing | done
version: 1
---
# Đăng ký & đăng nhập (auth)

Tham chiếu FE: `FE/Study_board/docs/specs/auth/spec.md` (FE đang giả định đăng nhập 1 chạm không mật khẩu — sẽ đổi theo spec này).

## Mục tiêu & phạm vi
Trong: đăng ký bằng email + mật khẩu, đăng nhập, cấp access token (JWT) + refresh token (lưu ở `sessions`), làm mới token, đăng xuất, lấy thông tin user hiện tại, guard xác thực dùng chung cho các API khác.
Ngoài: OAuth (Google), quên / đổi mật khẩu, xác thực email, rate limit đăng nhập, quản lý danh sách thiết bị, phân quyền theo `Role` (mới có field, chưa dùng), sửa FE.

## Role
Chưa phân quyền theo role. API công khai: register, login, refresh. Mọi API còn lại cần access token hợp lệ.

## Yêu cầu
- **FR-01** Đăng ký: email, mật khẩu, tên hiển thị → tạo user và đăng nhập luôn (trả token như login).
- **FR-02** Đăng nhập bằng email + mật khẩu → trả user + access token + refresh token.
- **FR-03** Làm mới: gửi refresh token → trả cặp token mới; refresh token cũ hết hiệu lực (rotate).
- **FR-04** Đăng xuất: thu hồi phiên hiện tại; refresh token của phiên đó không dùng được nữa.
- **FR-05** `GET /auth/me` trả user của access token.
- **FR-06** Guard xác thực: request không có / sai / hết hạn access token → 401 `UNAUTHORIZED`.

## Luật nghiệp vụ
- **BR-01** Email không phân biệt hoa thường (lưu lowercase, trim), duy nhất trong hệ thống.
- **BR-02** Mật khẩu 8–72 ký tự. Chỉ lưu hash (scrypt + salt ngẫu nhiên), không bao giờ trả ra API hay ghi log.
- **BR-03** Sai email hoặc sai mật khẩu trả cùng một lỗi `AUTH_INVALID_CREDENTIALS` (không tiết lộ email có tồn tại hay không).
- **BR-04** User `status` khác `active` không đăng nhập / refresh được → `AUTH_ACCOUNT_LOCKED`.
- **BR-05** Mỗi lần đăng nhập / đăng ký tạo 1 session. Access token sống 15 phút (`JWT_ACCESS_TTL`), refresh token 30 ngày (`REFRESH_TOKEN_TTL_DAYS`).
- **BR-06** Refresh token chỉ dùng được 1 lần. Dùng lại token đã bị thay → thu hồi cả session (nghi lộ token) và trả `AUTH_INVALID_REFRESH_TOKEN`.
- **BR-07** Đăng nhập thành công cập nhật `last_login_at`.

## Acceptance criteria
- **AC-AUTH-01** (FR-01) Given email chưa dùng, When register với email `Bao@Example.com`, mật khẩu hợp lệ, tên "Hoài Bảo", Then 201, trả `user { _id, email: "bao@example.com", name: "Hoài Bảo" }`, `accessToken`, `refreshToken`, `expiresIn`; DB lưu hash, không lưu mật khẩu gốc.
- **AC-AUTH-02** (FR-01, BR-01) Email đã tồn tại (khác hoa thường) → 409 `USER_EMAIL_EXISTED`.
- **AC-AUTH-03** (FR-01, BR-02) Email sai định dạng / mật khẩu < 8 ký tự / tên rỗng → 400 `VALIDATION_FAILED`, `details` = `[{ field, message }]`.
- **AC-AUTH-04** (FR-02, BR-07) Đúng email + mật khẩu → 200 trả user + token; `last_login_at` được cập nhật; tạo 1 session mới.
- **AC-AUTH-05** (FR-02, BR-03) Sai mật khẩu, hoặc email không tồn tại → 401 `AUTH_INVALID_CREDENTIALS`, cùng message.
- **AC-AUTH-06** (FR-02, FR-03, BR-04) User bị khoá → 403 `AUTH_ACCOUNT_LOCKED` khi login và khi refresh.
- **AC-AUTH-07** (FR-03) Refresh token hợp lệ → 200 trả cặp token mới; dùng lại refresh token cũ → 401 `AUTH_INVALID_REFRESH_TOKEN` và session bị thu hồi (token mới cũng hết dùng được).
- **AC-AUTH-08** (FR-03) Refresh token sai định dạng / không tồn tại / session hết hạn hoặc đã thu hồi → 401 `AUTH_INVALID_REFRESH_TOKEN`.
- **AC-AUTH-09** (FR-04) Logout với access token hợp lệ → 204; sau đó refresh bằng token của phiên đó → 401 `AUTH_INVALID_REFRESH_TOKEN`.
- **AC-AUTH-10** (FR-05) `GET /auth/me` với access token hợp lệ → 200 `{ user }`.
- **AC-AUTH-11** (FR-06) Không có header `Authorization`, token sai chữ ký, hoặc hết hạn → 401 `UNAUTHORIZED`.

## Quyết định (Claude tự đưa ra)
- **Token:** access token = JWT HS256 (`@nestjs/jwt`), payload `{ sub: userId, sid: sessionId }`, gửi qua header `Authorization: Bearer`. Refresh token = chuỗi opaque `<sessionId>.<32 byte ngẫu nhiên base64url>`; DB chỉ lưu SHA-256 của phần ngẫu nhiên. Refresh token gửi trong body JSON (không dùng cookie) cho FE dễ tích hợp.
- **Guard stateless:** chỉ kiểm chữ ký + hạn JWT, không tra DB mỗi request. Hệ quả: sau logout, access token cũ còn dùng được tối đa 15 phút.
- **Hash mật khẩu bằng `node:crypto` scrypt** (không thêm package bcrypt/argon2). Format lưu: `scrypt$<N>$<r>$<p>$<salt>$<hash>` để sau đổi tham số vẫn verify được hash cũ.
- Response user dùng `name` (DB `display_name`) cho khớp type `User` của FE; thêm `email`.
- Register đăng nhập luôn (trả token), FE không phải gọi login lần 2.
- `expiresIn` = số giây sống của access token.
- Lỗi validate trả `details: [{ field, message }]` (khớp `form-errors.ts` của FE), `field` là đường dẫn nối bằng dấu chấm (vd `labels.0.name`).
- Message lỗi tiếng Việt cố định; FE xử lý theo `code`.
- Hạ tầng dùng chung còn thiếu (`ErrorCode`, `AppException`, `GlobalExceptionFilter`, format lỗi Zod, CORS) làm trong plan này vì auth là feature đầu tiên.
- Không có e2e / test repository trong đợt này (chưa có connection string; đã chọn không thêm `mongodb-memory-server`) — service, guard, filter, controller test bằng mock.

## Lịch sử
- v1 2026-12-21: bản đầu
