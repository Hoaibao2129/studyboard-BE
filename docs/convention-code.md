# Convention code — Study_board

> Trạng thái: **DRAFT**. Các điểm từng để `❓` đã chốt khi làm feature `auth` / `boards` (2026-12-21).

Tài liệu này quy định cách tổ chức code và luồng xử lý request. Mọi module mới phải theo đúng các tầng dưới đây.

---

## 1. Luồng request

```
HTTP request
  │
  ▼
[Middleware]         (tuỳ chọn) logging, request-id…
  │
  ▼
[Guard]              Xác thực / phân quyền: ai được gọi route này?
  │                  Fail → AppException (401 / 403)
  ▼
[Pipe – Zod]         Validate + transform body / params / query bằng Zod schema
  │                  Fail → AppException (400, ErrorCode.VALIDATION_FAILED)
  ▼
[Controller]         Nhận input ĐÃ validate, gọi service, trả kết quả
  │
  ▼
[Service]            Business logic. Lấy data qua repository, KHÔNG tự query
  │                  Lỗi nghiệp vụ → throw AppException(ErrorCode.XXX)
  ▼
[Repository]         Tầng duy nhất chạm vào Mongoose Model / query DB
  │                  extends BaseRepository; KHÔNG bắt / format lỗi
  ▼
MongoDB

        Mọi lỗi ở bất kỳ tầng nào
                  │
                  ▼
[GlobalExceptionFilter]   Chuẩn hoá về 1 format response lỗi duy nhất (mục 11)
```

**Thứ tự Guard và Validate:** NestJS luôn chạy **Guard trước Pipe** (không đổi được). Hợp lý: request không có quyền bị chặn sớm, không tốn công validate, không lộ cấu trúc schema cho người chưa đăng nhập.

---

## 2. Trách nhiệm từng tầng

| Tầng | ĐƯỢC làm | KHÔNG được làm |
|---|---|---|
| **Guard** | Kiểm tra token, role, quyền truy cập resource | Business logic, validate body |
| **Zod schema / Pipe** | Kiểm tra kiểu, format, bắt buộc/tuỳ chọn; ép kiểu (`z.coerce`), default value | Query DB (vd check email đã tồn tại → việc của service) |
| **Controller** | Khai báo route, Swagger, gắn schema, lấy user từ request, gọi **1 method service**, trả kết quả | Business logic, gọi repository, `try/catch` để format lỗi |
| **Service** | Business logic, điều phối repository, kiểm tra điều kiện nghiệp vụ, throw `AppException` | Gọi `Model` trực tiếp, viết query Mongo (`$set`, `$in`, aggregate…) |
| **Repository** | Toàn bộ query: find, create, update, delete, aggregate, populate | Business logic, throw / bắt / format lỗi |
| **Exception filter** | Chuyển mọi lỗi thành response chuẩn, log lỗi | Business logic |

Quy tắc phụ thuộc: **chỉ gọi xuống, không gọi ngược**. Chi tiết import giữa các module ở mục 4.

---

## 3. Cấu trúc thư mục

```
src/
  main.ts
  app.module.ts
  common/                       # KHÔNG được import gì từ src/modules/
    constants/                  # hằng số dùng chung (không phải enum)
    enums/
      role.enum.ts              # Role
      error-code.enum.ts        # ErrorCode
      ...
    errors/
      app.exception.ts          # AppException
      error-messages.ts         # ErrorCode → { status, message }
    filters/
      global-exception.filter.ts
    database/
      base.repository.ts        # BaseRepository<T>
    guards/                     # JwtAuthGuard, RolesGuard…
    decorators/                 # @CurrentUser(), @Roles()…
    utils/
      zod.ts                    # ObjectIdSchema, helper Zod dùng chung
  modules/
    <feature>/
      <feature>.module.ts
      <feature>.controller.ts
      <feature>.service.ts
      <feature>.repository.ts
      enums/                    # enum chỉ module này dùng
        <feature>-status.enum.ts
      schemas/
        <feature>.schema.ts     # Mongoose schema
      dto/
        create-<feature>.dto.ts # Zod schema + type
        update-<feature>.dto.ts
        query-<feature>.dto.ts
      <feature>.service.spec.ts
      <feature>.controller.spec.ts
```

Đặt tên:
- File: `kebab-case` + hậu tố tầng (`user-profile.service.ts`, `role.enum.ts`).
- Class: `PascalCase` + hậu tố (`UserProfileService`, `UserProfileRepository`).
- Enum: tên `PascalCase` số ít (`Role`, `OrderStatus`); key `PascalCase` hoặc `UPPER_SNAKE` (`UPPER_SNAKE` cho `ErrorCode`, `PascalCase` cho phần còn lại); value là **string** lowercase/snake.
- Zod schema: `PascalCase` + `Schema` (`CreateUserSchema`); type cùng tên bỏ `Schema` + `Dto` (`CreateUserDto`).
- **Không tạo file barrel `index.ts`** (dễ sinh import vòng, xem mục 4).

---

## 4. Import giữa các module (tránh lỗi DI / import vòng)

### 4.1 Hướng phụ thuộc

```
modules/<feature>  ──►  common/
modules/A          ──►  modules/B        (chỉ 1 chiều)
common/            ──X  modules/          (CẤM)
```

- `common/` là tầng đáy: chỉ import thư viện ngoài và file khác trong `common/`.
- Giữa 2 feature module chỉ được phụ thuộc **một chiều**. Nếu A cần B **và** B cần A → sai thiết kế, xử lý theo 4.4.

### 4.2 Cách dùng service của module khác

```ts
// users.module.ts
@Module({
  imports: [MongooseModule.forFeature([{ name: User.name, schema: UserSchema }])],
  controllers: [UsersController],
  providers: [UsersService, UsersRepository],
  exports: [UsersService],               // chỉ export SERVICE
})
export class UsersModule {}

// boards.module.ts
@Module({
  imports: [UsersModule],                // import MODULE, không import provider
  providers: [BoardsService, BoardsRepository],
})
export class BoardsModule {}

// boards.service.ts
constructor(
  private readonly boardsRepository: BoardsRepository,
  private readonly usersService: UsersService,  // inject service đã được export
) {}
```

Quy tắc:
1. **Chỉ export service.** Không export repository, không export Mongoose model.
2. **Import module, không khai lại provider.** Không bao giờ thêm `UsersService` vào `providers` của module khác → sẽ tạo instance thứ 2 và lỗi thiếu dependency (`Nest can't resolve dependencies of UsersService…`).
3. **Không `forFeature` schema của module khác.** Cần data của module khác → gọi service của nó.
4. **Không `@Global()` cho feature module.** Chỉ `ConfigModule` (`isGlobal`) và kết nối DB là global.
5. Mọi feature module phải được import vào `AppModule` (trực tiếp hoặc gián tiếp).

### 4.3 Lưu ý riêng do project là ESM

- Import tương đối phải có đuôi `.js`.
- Import vòng giữa **file** (A.ts ↔ B.ts) trong ESM gây lỗi `ReferenceError: Cannot access 'X' before initialization` lúc khởi động, vì decorator + `emitDecoratorMetadata` đọc class ngay khi file được nạp. Đây là lỗi hay gặp nhất khi 2 module/service tham chiếu nhau.
- Import chỉ để lấy **type** (interface, type DTO) → dùng `import type { … }` để không sinh import lúc chạy.
- Enum, constant, Zod schema dùng chung đặt ở `common/` hoặc trong module sở hữu — **không** để module khác phải import ngược.

### 4.4 Khi gặp phụ thuộc 2 chiều

Thứ tự xử lý, ưu tiên từ trên xuống:
1. **Tách phần dùng chung** ra module mới (vd `BoardMembersModule`) mà cả A và B cùng import.
2. **Đảo chiều bằng event** (`@nestjs/event-emitter`) nếu một bên chỉ cần "báo" cho bên kia.
3. `forwardRef(() => XModule)` — **cấm dùng nếu chưa được duyệt**, vì trong ESM còn phải kèm `@Inject(forwardRef(() => XService))` + `import type` và rất dễ vỡ.

---

## 5. Enum — không hard code

Mọi giá trị cố định có ý nghĩa (role, trạng thái, loại, mã lỗi…) **phải** khai báo bằng enum. Cấm so sánh / gán chuỗi trực tiếp như `'admin'`, `'active'`.

```ts
// common/enums/role.enum.ts
export enum Role {
  Admin = 'admin',
  User = 'user',
}
```

```ts
// modules/boards/enums/board-status.enum.ts
export enum BoardStatus {
  Draft = 'draft',
  Published = 'published',
  Archived = 'archived',
}
```

Dùng enum ở mọi tầng:

```ts
// Mongoose
@Prop({ type: String, enum: Role, default: Role.User })
role: Role;

// Zod
export const UpdateRoleSchema = z.object({ role: z.enum(Role) });

// Guard / decorator
@Roles(Role.Admin)

// Service
if (user.role !== Role.Admin) throw new AppException(ErrorCode.FORBIDDEN);

// Swagger
@ApiProperty({ enum: Role })
```

Quy tắc:
- Dùng `enum` thường với **giá trị string**. Không dùng `const enum` (không chạy với `isolatedModules`), không dùng enum số (DB khó đọc, đổi thứ tự là hỏng data).
- Enum dùng ≥ 2 module → `common/enums/`. Chỉ 1 module dùng → `modules/<feature>/enums/`.
- Đổi / xoá value của enum đã lưu trong DB = thay đổi dữ liệu → phải có migration.

---

## 6. Validate với Zod

Pipe `StandardSchemaValidationPipe` bật global ở `src/app.setup.ts` (`configureApp`, dùng chung cho `main.ts` và test HTTP), có `exceptionFactory` để trả lỗi theo format chung (mục 11). Chỉ cần gắn schema vào param.

```ts
// modules/users/dto/create-user.dto.ts
import { z } from 'zod';
import { Role } from '../../../common/enums/role.enum.js';

export const CreateUserSchema = z.object({
  email: z.email(),
  name: z.string().trim().min(1).max(100),
  role: z.enum(Role).default(Role.User),
});
export type CreateUserDto = z.infer<typeof CreateUserSchema>;
```

```ts
// query string: dùng z.coerce vì giá trị luôn là string
export const ListUserQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  keyword: z.string().trim().optional(),
});
```

```ts
// common/utils/zod.ts
export const ObjectIdSchema = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
```

Quy tắc:
- Mọi input từ client (`@Body`, `@Param`, `@Query`) **phải** có schema.
- `update-*.dto.ts` tái sử dụng bằng `CreateXSchema.partial()` khi phù hợp.
- Không validate lại trong service những gì Zod làm được.

---

## 7. Guard

```ts
// common/decorators/roles.decorator.ts
export const Roles = Reflector.createDecorator<Role[]>();
```

```ts
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles([Role.Admin])
@Delete(':id')
remove(@Param('id', { schema: ObjectIdSchema }) id: string) { … }
```

- Guard dùng chung đặt ở `common/guards/`, riêng 1 module thì đặt trong module.
- Guard trả `true` hoặc throw `AppException(ErrorCode.UNAUTHORIZED | ErrorCode.FORBIDDEN)`.
- **Auth = JWT Bearer** (`docs/specs/auth/`): `JwtAuthGuard` (`common/guards/`) chỉ kiểm chữ ký + hạn access token, gắn `request.user = { userId, sessionId }`; lấy ra bằng `@CurrentUser()`. Guard trả `UNAUTHORIZED` khi thiếu / sai / hết hạn token.
- `JwtModule` đăng ký `global` trong `AppModule` (hạ tầng như `ConfigModule`) để mọi feature module dùng `@UseGuards(JwtAuthGuard)` mà không import `AuthModule`.
- Tham số chỉ để đọc user (`@CurrentUser()`) không qua Zod pipe (pipe bỏ qua custom decorator).

---

## 8. Controller

```ts
@ApiTags('users')
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Post()
  @ApiOperation({ summary: 'Tạo user' })
  @ApiResponse({ status: 201, description: 'Created' })
  create(@Body({ schema: CreateUserSchema }) body: CreateUserDto) {
    return this.usersService.create(body);
  }

  @Get(':id')
  findOne(@Param('id', { schema: ObjectIdSchema }) id: string) {
    return this.usersService.getById(id);
  }
}
```

- Mỗi handler gọi **một** method service rồi return. Không `if/else` nghiệp vụ.
- Không `try/catch` — để lỗi đi lên `GlobalExceptionFilter`.
- Swagger: `@ApiTags` ở class; `@ApiOperation`, `@ApiResponse` ở handler. Zod không tự sinh doc → dùng `@ApiBody`/`@ApiQuery` khi cần mô tả input.

---

## 9. Service

```ts
@Injectable()
export class UsersService {
  constructor(private readonly usersRepository: UsersRepository) {}

  async create(dto: CreateUserDto) {
    if (await this.usersRepository.existsByEmail(dto.email)) {
      throw new AppException(ErrorCode.USER_EMAIL_EXISTED);
    }
    return this.usersRepository.create(dto);
  }

  async getById(id: string) {
    const user = await this.usersRepository.findById(id);
    if (!user) throw new AppException(ErrorCode.USER_NOT_FOUND);
    return user;
  }
}
```

- Lấy data qua method **tên nghiệp vụ** của repository (`existsByEmail`, `findActiveByOwner`), không tự dựng filter Mongo.
- Lỗi nghiệp vụ → `throw new AppException(ErrorCode.XXX)`. **Không** throw `NotFoundException`/`BadRequestException`… trực tiếp, **không** throw chuỗi message tự viết.
- Kiểm tra trước những gì biết trước (vd email trùng) để trả lỗi rõ ràng; filter chỉ là lưới an toàn cho lỗi DB lọt qua.
- Thao tác ghi nhiều collection cần nhất quán → dùng transaction (session truyền xuống repository).

---

## 10. Repository & BaseRepository

### 10.1 BaseRepository

`src/common/database/base.repository.ts` — các method CRUD dùng chung. Mọi repository **extends** class này.

```ts
import { ClientSession, Model, ProjectionType, QueryFilter, QueryOptions, UpdateQuery } from 'mongoose';

export interface PaginateOptions {
  page: number;
  limit: number;
  sort?: Record<string, 1 | -1>;
}

export interface PaginateResult<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export abstract class BaseRepository<T> {
  protected constructor(protected readonly model: Model<T>) {}

  create(data: Partial<T>, session?: ClientSession) { … }
  createMany(data: Partial<T>[], session?: ClientSession) { … }

  findById(id: string, projection?: ProjectionType<T>) { … }
  findOne(filter: QueryFilter<T>, projection?: ProjectionType<T>) { … }
  findMany(filter: QueryFilter<T>, projection?: ProjectionType<T>, options?: QueryOptions<T>) { … }
  paginate(filter: QueryFilter<T>, options: PaginateOptions): Promise<PaginateResult<T>> { … }

  count(filter: QueryFilter<T>) { … }
  exists(filter: QueryFilter<T>): Promise<boolean> { … }

  updateById(id: string, update: UpdateQuery<T>, session?: ClientSession) { … } // trả doc mới
  updateMany(filter: QueryFilter<T>, update: UpdateQuery<T>, session?: ClientSession) { … }

  deleteById(id: string, session?: ClientSession) { … }
  deleteMany(filter: QueryFilter<T>, session?: ClientSession) { … }
}
```

Quy ước bên trong:
- Query đọc dùng `.lean()` → trả plain object.
- `updateById` dùng `{ new: true, runValidators: true }`.
- `paginate` chạy `find` + `countDocuments` song song (`Promise.all`).
- Không throw, không `try/catch`: không tìm thấy → trả `null`; lỗi DB để nổi lên filter.
- Soft delete **không** mặc định: collection có `deleted_at` (hiện là `boards`, `cards`) dùng `SoftDeleteRepository` (`common/database/soft-delete.repository.ts`) — mọi query tự thêm `deleted_at: null`, có `softDeleteById` / `restoreById`.
- Các method nhận `filter` tự do (`findOne/findMany/count/exists/updateOne/updateMany/deleteMany/aggregate`) là `protected`, buộc repository con viết method tên nghiệp vụ; chỉ `create/createMany/findById/updateById/deleteById/paginate` là `public`.
- Repository mới chỉ `extends` base; method nghiệp vụ chỉ thêm khi có feature cần.

### 10.2 Repository của module

```ts
@Injectable()
export class UsersRepository extends BaseRepository<User> {
  constructor(@InjectModel(User.name) userModel: Model<User>) {
    super(userModel);
  }

  existsByEmail(email: string) {
    return this.exists({ email });
  }

  findActiveAdmins() {
    return this.findMany({ role: Role.Admin, isActive: true }, undefined, { sort: { createdAt: -1 } });
  }
}
```

- Query đặc thù (aggregate, populate, `$regex`, `$in`…) viết tại đây, đặt tên theo nghiệp vụ.
- Khai trong `providers` của module; **không export**.

### 10.3 Mongoose schema

```ts
@Schema({ timestamps: true, versionKey: false })
export class User {
  @Prop({ required: true, unique: true, lowercase: true, trim: true })
  email: string;

  @Prop({ type: String, enum: Role, default: Role.User })
  role: Role;
}
export type UserDocument = HydratedDocument<User>;
export const UserSchema = SchemaFactory.createForClass(User);
```

- Luôn `timestamps: true`. Index khai bằng `UserSchema.index(...)` ngay dưới schema.

---

## 11. Xử lý lỗi — pipeline lỗi tập trung

**Nguyên tắc:** client chỉ nhận lỗi do BE định nghĩa. Lỗi gốc từ MongoDB / Mongoose / thư viện **không bao giờ** trả thẳng ra ngoài (lộ tên collection, field, index, stack) — chỉ được ghi log.

### 11.1 Các thành phần

**`ErrorCode`** — `common/enums/error-code.enum.ts`

```ts
export enum ErrorCode {
  // chung
  INTERNAL_ERROR = 'INTERNAL_ERROR',
  VALIDATION_FAILED = 'VALIDATION_FAILED',
  UNAUTHORIZED = 'UNAUTHORIZED',
  FORBIDDEN = 'FORBIDDEN',
  NOT_FOUND = 'NOT_FOUND',
  DUPLICATE_RESOURCE = 'DUPLICATE_RESOURCE',
  INVALID_ID = 'INVALID_ID',
  // theo module: <MODULE>_<LỖI>
  USER_NOT_FOUND = 'USER_NOT_FOUND',
  USER_EMAIL_EXISTED = 'USER_EMAIL_EXISTED',
}
```

**`ERROR_MESSAGES`** — `common/errors/error-messages.ts`: 1 chỗ duy nhất map mã → HTTP status + message.

```ts
export const ERROR_MESSAGES: Record<ErrorCode, { status: HttpStatus; message: string }> = {
  [ErrorCode.INTERNAL_ERROR]: { status: HttpStatus.INTERNAL_SERVER_ERROR, message: 'Đã có lỗi xảy ra, vui lòng thử lại sau' },
  [ErrorCode.VALIDATION_FAILED]: { status: HttpStatus.BAD_REQUEST, message: 'Dữ liệu không hợp lệ' },
  [ErrorCode.USER_NOT_FOUND]: { status: HttpStatus.NOT_FOUND, message: 'Không tìm thấy người dùng' },
  [ErrorCode.USER_EMAIL_EXISTED]: { status: HttpStatus.CONFLICT, message: 'Email đã được sử dụng' },
  // ...
};
```

Kiểu `Record<ErrorCode, …>` buộc mọi mã lỗi mới phải có message — thiếu là `tsc` báo lỗi.

**`AppException`** — `common/errors/app.exception.ts`

```ts
export class AppException extends HttpException {
  constructor(
    readonly code: ErrorCode,
    readonly details?: unknown,      // vd danh sách field lỗi
  ) {
    super(ERROR_MESSAGES[code].message, ERROR_MESSAGES[code].status);
  }
}
```

**`GlobalExceptionFilter`** — `common/filters/global-exception.filter.ts`, đăng ký global (`APP_FILTER`).

### 11.2 Bảng chuyển đổi trong filter

| Lỗi bắt được | HTTP | `code` trả về | Ghi chú |
|---|---|---|---|
| `AppException` | theo `ERROR_MESSAGES` | code của nó | Lỗi nghiệp vụ |
| Lỗi Zod (qua `exceptionFactory` của pipe) | 400 | `VALIDATION_FAILED` | `details` = `[{ field, message }]`, `field` là path nối bằng dấu chấm (`labels.0.name`) — khớp `form-errors.ts` của FE |
| `HttpException` khác của Nest (vd 404 route không tồn tại) | giữ status | map status → code chung (`NOT_FOUND`, `UNAUTHORIZED`…) | |
| Mongo duplicate key (`MongoServerError`, `code === 11000`) | 409 | `DUPLICATE_RESOURCE` | `details` = `{ fields: [...] }` tên field trùng (lấy từ `keyValue`), **không** trả giá trị/index |
| Mongoose `CastError` | 400 | `INVALID_ID` | |
| Mongoose `ValidationError` | 400 | `VALIDATION_FAILED` | Chỉ trả path + message ngắn |
| Mọi lỗi khác | 500 | `INTERNAL_ERROR` | Message chung; log đầy đủ stack |

### 11.3 Format response lỗi (thống nhất mọi endpoint)

```json
{
  "statusCode": 409,
  "code": "USER_EMAIL_EXISTED",
  "message": "Email đã được sử dụng",
  "details": null,
  "path": "/users",
  "timestamp": "2026-12-21T08:00:00.000Z"
}
```

FE dựa vào `code` (ổn định) để xử lý; `message` để hiển thị.

### 11.4 Log

- 5xx và lỗi không nhận diện được → `logger.error` kèm stack + lỗi gốc.
- 4xx → `logger.warn` (hoặc bỏ qua), không log stack.

### 11.5 Quy tắc

- Service: chỉ `throw new AppException(ErrorCode.X)`.
- Controller, repository: không `try/catch` để đổi lỗi.
- Thêm lỗi mới = thêm value vào `ErrorCode` + entry trong `ERROR_MESSAGES`.
- Message tiếng Việt cố định; FE xử lý theo `code`. Message validate mặc định của Zod dùng locale `vi` (`z.config(z.locales.vi())` trong `app.setup.ts`).

---

## 12. Response thành công

- Trả thẳng data (không bọc `{ data, meta }`); danh sách phân trang trả `PaginateResult`.
- Response API dùng **camelCase** và tên field theo hợp đồng với FE (vd `title`); DB giữ `snake_case`. Map ở file `<feature>.mapper.ts` (hoặc method `toResponse` của service), không trả thẳng document.

---

## 13. Test

| Tầng | Cách test |
|---|---|
| Service | Unit test, mock repository bằng `jest.fn()`; kiểm tra cả trường hợp throw đúng `ErrorCode` — **bắt buộc** |
| Controller | Unit test, mock service; kiểm tra gọi đúng method |
| Exception filter | Unit test từng dòng trong bảng 11.2 |
| Repository | Chưa có DB test (chưa dùng `mongodb-memory-server`): test filter bằng model giả khi query có logic (escape regex, scope…) |
| HTTP | `src/app.http.spec.ts`: chạy cả `AppModule` qua supertest, thay model Mongoose + connection bằng bản giả — kiểm Guard → Zod pipe → controller → filter khi chưa có DB |
| E2E | `test/*.e2e-spec.ts`, chạy cả luồng Guard → Zod → Controller → DB |

**Tag truy vết:** test thực thi một acceptance criteria phải bắt đầu tên bằng tag AC của spec, vd `it('[AC-USR-02] throws USER_EMAIL_EXISTED when email is taken', …)`.

---

## 14. Checklist khi thêm 1 feature

1. Tạo `src/modules/<feature>/` theo mục 3.
2. Enum cho mọi giá trị cố định (mục 5).
3. Mongoose schema trong `schemas/`.
4. Repository extends `BaseRepository`, thêm method nghiệp vụ.
5. Zod schema trong `dto/`.
6. Thêm `ErrorCode` + `ERROR_MESSAGES` cho lỗi nghiệp vụ mới.
7. Service: business logic, gọi repository, throw `AppException`.
8. Controller + Swagger + gắn Zod schema + Guard.
9. Module: `MongooseModule.forFeature`, providers (service, repository), chỉ export service; import module phụ thuộc theo mục 4.
10. Import module vào `AppModule`.
11. Test service (bắt buộc), controller.
12. `npm run lint && npm test && npm run build`.
