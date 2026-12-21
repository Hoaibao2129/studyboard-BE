# CLAUDE.md — Study_board

Backend API viết bằng NestJS. Đã có: auth (đăng ký / đăng nhập JWT + refresh token), tạo & liệt kê board. Spec ở `docs/specs/`.

## Công nghệ

| Mảng | Công nghệ | Ghi chú |
|---|---|---|
| Framework | NestJS 12 (`@nestjs/platform-express`) | TypeScript 6, `strict` |
| DB | MongoDB qua `@nestjs/mongoose` + `mongoose` 9 | Kết nối ở `src/app.module.ts`, đọc `MONGODB_URI` |
| Config | `@nestjs/config` | `ConfigModule` global, đọc `.env` |
| Validate | Zod 4 | Dùng `StandardSchemaValidationPipe` có sẵn của Nest, bật global trong `src/app.setup.ts` |
| API docs | `@nestjs/swagger` | UI ở `/docs` |
| Test | Jest 30 + `ts-jest` (ESM) | Unit `src/**/*.spec.ts`, e2e `test/*.e2e-spec.ts` |
| Lint / format | oxlint, prettier | |

## Cấu trúc

```
src/
  main.ts          # bootstrap: configureApp, Swagger, listen PORT
  app.setup.ts     # configureApp: global Zod pipe (lỗi → VALIDATION_FAILED), CORS — dùng chung cho test HTTP
  app.http.spec.ts # test HTTP cả app với model Mongoose giả (không cần DB)
  common/          # BaseRepository, ErrorCode/AppException, GlobalExceptionFilter, JwtAuthGuard, @CurrentUser, env schema
  modules/         # users, sessions, auth, boards, cards, activities
  scripts/         # script chạy tay (seed:roadmap)
  app.module.ts    # root module: ConfigModule, MongooseModule, import các module khác
  app.controller.ts / app.service.ts   # mẫu
test/
  app.e2e-spec.ts, jest-e2e.json
jest.config.json   # config unit test
.env / .env.example  # PORT, MONGODB_URI, JWT_ACCESS_SECRET, JWT_ACCESS_TTL, REFRESH_TOKEN_TTL_DAYS, CORS_ORIGIN (validate bằng Zod lúc khởi động: common/config/env.schema.ts)
```

## Luồng request & tổ chức code

**Trước khi viết code cho feature/module, đọc [`docs/convention-code.md`](docs/convention-code.md)** — quy định chi tiết từng tầng, BaseRepository, cấu trúc thư mục, checklist.

```
Request → Guard → Zod Pipe → Controller → Service → Repository (extends BaseRepository) → MongoDB
```

- **Guard**: auth / phân quyền (Nest luôn chạy Guard trước Pipe).
- **Zod Pipe**: validate `@Body/@Param/@Query({ schema })`.
- **Controller**: route + Swagger, gọi 1 method service, không business logic.
- **Service**: business logic, lấy data qua repository, **không** query DB trực tiếp.
- **Repository**: nơi duy nhất chạm Mongoose Model; method CRUD chung nằm ở `src/common/database/base.repository.ts`.
- **Lỗi**: service `throw new AppException(ErrorCode.X)`; `GlobalExceptionFilter` chuẩn hoá mọi lỗi (kể cả lỗi Mongo) về 1 format — không bao giờ trả lỗi DB thô ra client.
- **Enum**: role, status, mã lỗi… luôn là enum (string value), không hard code chuỗi.
- **Import module**: `common/` không import `modules/`; feature module chỉ export service, phụ thuộc 1 chiều, không `forwardRef` nếu chưa được duyệt.

Module mới đặt ở `src/modules/<feature>/`, import vào `AppModule`.

## Quy trình làm tính năng — `/sdd`

Làm tính năng mới, đổi nghiệp vụ, sửa bug → dùng `/sdd <mô tả>` (`.claude/skills/sdd/SKILL.md`):

```
spec + design → 🚦 duyệt → tasks → 🚦 duyệt → overview → 🚦 duyệt → code hết → kiểm & báo
```

- Spec lưu ở `docs/specs/<feature>/` (`spec.md`, `plan.md`, `history/` chứa bản cũ khi đổi nghiệp vụ).
- **Không dùng `superpowers:brainstorming` / `writing-plans`** khi làm tính năng — `/sdd` thay thế.
- Không code tính năng khi chưa có spec đã duyệt. Claude **không commit**.

## Lệnh

```bash
npm run start:dev   # chạy dev (cần MONGODB_URI)
npm run build
npm test            # unit test
npm run test:e2e    # e2e (cần MONGODB_URI vì load cả AppModule)
npm run test:cov
npm run lint
npm run format
```

## Quy ước bắt buộc

- **ESM**: `package.json` có `"type": "module"`. Import tương đối phải có đuôi `.js` (`import { X } from './x.js'`). Không có `__dirname` → dùng `import.meta.dirname`.
- **Test dùng Jest**, không phải Vitest: mock bằng `jest.fn()`. Với ESM, `jest` global không tự có trong mọi trường hợp → nếu cần thì `import { jest } from '@jest/globals'`.
- **Validate bằng Zod**, không dùng `class-validator`/`class-transformer`:
  ```ts
  const CreateX = z.object({ name: z.string().min(1) });
  type CreateXDto = z.infer<typeof CreateX>;

  @Post()
  create(@Body({ schema: CreateX }) body: CreateXDto) {}
  ```
- **Swagger**: Zod schema không tự sinh doc → mô tả bằng decorator `@ApiTags`, `@ApiBody`, `@ApiResponse`… trên controller.
- **Mongoose**: định nghĩa schema bằng `@Schema()` / `@Prop()` + `SchemaFactory`, đăng ký qua `MongooseModule.forFeature` trong module của feature, inject bằng `@InjectModel`.
- **Env**: không hardcode secret / connection string; thêm biến mới vào cả `.env` và `.env.example`, đọc qua `ConfigService`.
