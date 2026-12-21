# Plan — Đăng ký & đăng nhập (v1)

## Design

### Hạ tầng dùng chung (`src/common/`)
- `enums/error-code.enum.ts` — `ErrorCode` (chung + theo module, bảng dưới).
- `errors/error-messages.ts` — `ERROR_MESSAGES: Record<ErrorCode, { status, message }>`.
- `errors/app.exception.ts` — `AppException(code, details?)`.
- `filters/global-exception.filter.ts` — đăng ký `APP_FILTER`; chuyển lỗi theo bảng 11.2 convention; format `{ statusCode, code, message, details, path, timestamp }`.
- `main.ts` — `StandardSchemaValidationPipe` có `exceptionFactory` → `AppException(VALIDATION_FAILED, [{ field, message }])`; `enableCors({ origin: CORS_ORIGIN })`.
- `utils/zod.ts` — `ObjectIdSchema`, `EmailSchema`.
- `guards/jwt-auth.guard.ts` — đọc `Authorization: Bearer`, `JwtService.verifyAsync`, gắn `request.user = { userId, sessionId }`; lỗi → `AppException(UNAUTHORIZED)`.
- `decorators/current-user.decorator.ts` — `@CurrentUser()` trả `AuthUser { userId, sessionId }`.
- `types/auth-user.ts` — interface `AuthUser`.
- `config/env.schema.ts` — Zod validate env lúc khởi động (`ConfigModule.forRoot({ validate })`).

Guard nằm ở `common/` nhưng cần `JwtService` → `JwtModule.registerAsync({ global: true })` khai trong `AppModule` (hạ tầng như ConfigModule), để mọi feature module dùng guard mà không import `AuthModule`.

### Module
- `src/modules/auth/` — controller, service, `password-hasher.ts`, `refresh-token.ts`, `dto/`. Phụ thuộc: `UsersModule`, `SessionsModule`.
- `src/modules/users/` — thêm `UsersService` (export). Repository thêm method nghiệp vụ.
- `src/modules/sessions/` — thêm `SessionsService` (export). Repository thêm method nghiệp vụ.

### Schema
Không đổi schema `users`, `sessions` (đã có đủ field: `email`, `display_name`, `password_hash` ẩn, `status`, `last_login_at`; session `refresh_token_hash` ẩn, `expires_at` TTL, `revoked_at`).

### Endpoint
| Method / path | Guard | Input (Zod) | Response | ErrorCode | AC |
|---|---|---|---|---|---|
| `POST /auth/register` | — | body `{ email, password, name }` | 201 `AuthResponse` | `USER_EMAIL_EXISTED`, `VALIDATION_FAILED` | 01–03 |
| `POST /auth/login` | — | body `{ email, password }` | 200 `AuthResponse` | `AUTH_INVALID_CREDENTIALS`, `AUTH_ACCOUNT_LOCKED` | 04–06 |
| `POST /auth/refresh` | — | body `{ refreshToken }` | 200 `AuthResponse` | `AUTH_INVALID_REFRESH_TOKEN`, `AUTH_ACCOUNT_LOCKED` | 06–08 |
| `POST /auth/logout` | JWT | — | 204 | `UNAUTHORIZED` | 09 |
| `GET /auth/me` | JWT | — | 200 `{ user: UserResponse }` | `UNAUTHORIZED` | 10–11 |

- `UserResponse = { _id, email, name }`
- `AuthResponse = { user: UserResponse, accessToken, refreshToken, expiresIn }`
- Zod: `email` = `z.email()` trim + lowercase, ≤ 254 · `password` 8–72 · `name` trim 1–100 · `refreshToken` string 1–200.

### Luồng chính
- **register:** `existsByEmail` → có thì `USER_EMAIL_EXISTED` → hash → `UsersService.createWithPassword` → `issueTokens(user)`.
- **login:** `findByEmailWithPassword` → không có / không có `password_hash` / verify sai → `AUTH_INVALID_CREDENTIALS` → `status !== active` → `AUTH_ACCOUNT_LOCKED` → `touchLastLogin` → `issueTokens`.
- **issueTokens(user, device):** tạo `_id` session trước, sinh refresh token `<sid>.<secret>`, lưu session `{ user_id, refresh_token_hash: sha256(secret), device, expires_at }`, ký JWT `{ sub, sid }`.
- **refresh:** parse token → sai định dạng → `AUTH_INVALID_REFRESH_TOKEN` → `findActiveWithHash(sid)` → không có → lỗi → hash không khớp → `revoke(sid)` + lỗi (BR-06) → user không active → `AUTH_ACCOUNT_LOCKED` → `rotate(sid, oldHash, newHash, newExpires)` trả `false` (bị request khác rotate trước) → lỗi → ký JWT mới.
- **logout:** `revoke(sessionId)` từ access token.
- `device` lấy từ `User-Agent` + IP của request (controller truyền xuống service).

### Enum / ErrorCode mới
| Code | HTTP | Message |
|---|---|---|
| `INTERNAL_ERROR` | 500 | Đã có lỗi xảy ra, vui lòng thử lại sau |
| `VALIDATION_FAILED` | 400 | Dữ liệu không hợp lệ |
| `UNAUTHORIZED` | 401 | Vui lòng đăng nhập |
| `FORBIDDEN` | 403 | Bạn không có quyền thực hiện thao tác này |
| `NOT_FOUND` | 404 | Không tìm thấy dữ liệu |
| `DUPLICATE_RESOURCE` | 409 | Dữ liệu đã tồn tại |
| `INVALID_ID` | 400 | Id không hợp lệ |
| `USER_EMAIL_EXISTED` | 409 | Email đã được sử dụng |
| `AUTH_INVALID_CREDENTIALS` | 401 | Email hoặc mật khẩu không đúng |
| `AUTH_INVALID_REFRESH_TOKEN` | 401 | Phiên đăng nhập không hợp lệ hoặc đã hết hạn |
| `AUTH_ACCOUNT_LOCKED` | 403 | Tài khoản đã bị khoá |

### Env mới
`JWT_ACCESS_SECRET` (bắt buộc, ≥ 32 ký tự) · `JWT_ACCESS_TTL` (mặc định `15m`) · `REFRESH_TOKEN_TTL_DAYS` (mặc định `30`) · `CORS_ORIGIN` (mặc định `http://localhost:5173`).

### Package mới
`@nestjs/jwt`.

## Tasks
Hạ tầng chung (T0–T3) làm trước, `boards` dùng lại.

- [x] T0 Package + env: cài `@nestjs/jwt`; `common/config/env.schema.ts` (Zod: `MONGODB_URI`, `JWT_ACCESS_SECRET` ≥ 32, `JWT_ACCESS_TTL`, `REFRESH_TOKEN_TTL_DAYS`, `CORS_ORIGIN`, `PORT`) + test; `ConfigModule.forRoot({ validate })`, `JwtModule.registerAsync({ global: true })` trong `app.module.ts`; thêm biến vào `.env.example` · (hạ tầng)
- [x] T1 Lỗi chuẩn: `common/enums/error-code.enum.ts`, `common/errors/error-messages.ts`, `common/errors/app.exception.ts` · (AC-AUTH-02, 05, 06, 08, 11)
- [x] T2 `common/filters/global-exception.filter.ts` + test từng dòng bảng 11.2 (AppException, HttpException khác, Mongo 11000, CastError, ValidationError, lỗi lạ); đăng ký `APP_FILTER`. `main.ts`: `exceptionFactory` của Zod pipe → `VALIDATION_FAILED` + `details [{ field, message }]` (tách hàm `zodIssuesToDetails` trong `common/utils/zod.ts` + test), `enableCors`; `ObjectIdSchema`, `EmailSchema` · (AC-AUTH-03)
- [x] T3 `common/types/auth-user.ts`, `common/guards/jwt-auth.guard.ts` + test (thiếu header / sai chữ ký / hết hạn / hợp lệ), `common/decorators/current-user.decorator.ts` · (AC-AUTH-11)
- [x] T4 Users: `UsersRepository` thêm `existsByEmail`, `findByEmailWithPassword`, `touchLastLogin`; `UsersService` (`createWithPassword`, `findByEmailWithPassword`, `getActiveById`, `touchLastLogin`, `toResponse`) + test; `UsersModule` export service · (AC-AUTH-01, 02, 04, 10)
- [x] T5 Sessions: `SessionsRepository` thêm `findActiveWithHash`, `rotateRefreshToken`, `revokeById`; `SessionsService` (`create`, `findActiveWithHash`, `rotate`, `revoke`) + test; `SessionsModule` export service · (AC-AUTH-04, 07, 08, 09)
- [x] T6 Auth tiện ích: `modules/auth/password-hasher.ts` (scrypt hash/verify) + test; `modules/auth/refresh-token.ts` (generate / parse `<sid>.<secret>`, sha256) + test · (AC-AUTH-01, 07, 08)
- [x] T7 Auth DTO: `dto/register.dto.ts`, `dto/login.dto.ts`, `dto/refresh.dto.ts` (Zod) + test schema · (AC-AUTH-03)
- [x] T8 `AuthService` — test trước: register, login, refresh (rotate, reuse → revoke, hết hạn, sai định dạng, user khoá), logout, me · (AC-AUTH-01, 02, 04–10)
- [x] T9 `AuthController` + Swagger (`@ApiBearerAuth` cho route có guard) + test controller; `AuthModule` (import Users, Sessions), import vào `AppModule`; `DocumentBuilder.addBearerAuth()` · (AC-AUTH-01, 04, 07, 09, 10, 11)
- [x] T10 Cập nhật `docs/convention-code.md` (format `details` dùng `field`, auth = JWT Bearer, guard global JwtModule) và `CLAUDE.md` nếu cần · (—)

## Vấn đề
- FE cần sửa: màn đăng nhập (email + mật khẩu), thêm màn đăng ký, gắn header `Authorization`, gọi `/auth/refresh` khi gặp 401 — ngoài phạm vi BE.
- Chưa có connection string → chưa chạy e2e (`test/app.e2e-spec.ts`) và chưa thử trên MongoDB thật. Luồng HTTP đã kiểm bằng `src/app.http.spec.ts` (model giả). Khi có DB: thêm `MONGODB_URI` + `JWT_ACCESS_SECRET` vào `.env`, chạy `npm run start:dev` và `npm run test:e2e`.
- Phát sinh khi code: tách `configureApp` ra `src/app.setup.ts` để test HTTP dùng chung cấu hình pipe / CORS với `main.ts`; thêm `ErrorCode.BAD_REQUEST` cho các HttpException 4xx khác (vd 413) không có mã riêng.
