import type {
  ClientSession,
  Model,
  PipelineStage,
  ProjectionType,
  QueryFilter,
  QueryOptions,
  Types,
  UpdateQuery,
} from 'mongoose';

/** Id nhận vào repository: chuỗi 24 hex (đã validate ở Zod) hoặc ObjectId. */
export type EntityId = string | Types.ObjectId;

/** Plain object trả về từ query `.lean()`. */
export type LeanDoc<T> = T & { _id: Types.ObjectId };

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

/**
 * CRUD dùng chung cho mọi repository (docs/convention-code.md mục 10).
 *
 * - Đọc luôn `.lean()` → trả plain object, không trả Mongoose document.
 * - Không throw, không try/catch: không thấy → `null` / `false`; lỗi DB để nổi lên GlobalExceptionFilter.
 * - Method nhận `filter` tự do là `protected`: repository con phải bọc bằng method tên nghiệp vụ,
 *   service không tự dựng filter Mongo.
 * - Mọi filter đi qua `scope()` — lớp con override để thêm điều kiện mặc định (vd. bỏ bản ghi đã xoá mềm).
 */
export abstract class BaseRepository<T> {
  protected constructor(protected readonly model: Model<T>) {}

  /** Điều kiện áp cho mọi truy vấn đọc / sửa / xoá. Mặc định không thêm gì. */
  protected scope(filter: QueryFilter<T>): QueryFilter<T> {
    return filter;
  }

  protected byId(id: EntityId): QueryFilter<T> {
    return { _id: id } as QueryFilter<T>;
  }

  // ---------- public: thao tác theo id, không lộ filter ----------

  async create(data: Partial<T>, session?: ClientSession): Promise<LeanDoc<T>> {
    const doc = await new this.model(data).save({ session });
    return doc.toObject() as LeanDoc<T>;
  }

  async createMany(
    data: Partial<T>[],
    session?: ClientSession,
  ): Promise<LeanDoc<T>[]> {
    if (data.length === 0) return [];
    const docs = await this.model.insertMany(data, { session });
    return docs.map((doc) => doc.toObject() as LeanDoc<T>);
  }

  findById(
    id: EntityId,
    projection?: ProjectionType<T>,
  ): Promise<LeanDoc<T> | null> {
    return this.findOne(this.byId(id), projection);
  }

  paginate(
    filter: QueryFilter<T>,
    options: PaginateOptions,
  ): Promise<PaginateResult<LeanDoc<T>>> {
    return this.paginateScoped(filter, options);
  }

  /** Trả document sau khi sửa, `null` nếu không tìm thấy. */
  updateById(
    id: EntityId,
    update: UpdateQuery<T>,
    session?: ClientSession,
  ): Promise<LeanDoc<T> | null> {
    return this.model
      .findOneAndUpdate(this.scope(this.byId(id)), update, {
        returnDocument: 'after',
        runValidators: true,
        session,
      })
      .lean<LeanDoc<T>>()
      .exec();
  }

  /** Xoá cứng. `true` nếu có document bị xoá. */
  async deleteById(id: EntityId, session?: ClientSession): Promise<boolean> {
    const result = await this.model
      .deleteOne(this.scope(this.byId(id)), { session })
      .exec();
    return result.deletedCount === 1;
  }

  // ---------- protected: filter tự do, chỉ repository con dùng ----------

  protected findOne(
    filter: QueryFilter<T>,
    projection?: ProjectionType<T>,
    options?: QueryOptions<T>,
  ): Promise<LeanDoc<T> | null> {
    return this.model
      .findOne(this.scope(filter), projection, options)
      .lean<LeanDoc<T>>()
      .exec();
  }

  protected findMany(
    filter: QueryFilter<T>,
    projection?: ProjectionType<T>,
    options?: QueryOptions<T>,
  ): Promise<LeanDoc<T>[]> {
    return this.model
      .find(this.scope(filter), projection, options)
      .lean<LeanDoc<T>[]>()
      .exec();
  }

  protected async paginateScoped(
    filter: QueryFilter<T>,
    { page, limit, sort = { _id: -1 } }: PaginateOptions,
  ): Promise<PaginateResult<LeanDoc<T>>> {
    const scoped = this.scope(filter);
    const [items, total] = await Promise.all([
      this.model
        .find(scoped)
        .sort(sort)
        .skip((page - 1) * limit)
        .limit(limit)
        .lean<LeanDoc<T>[]>()
        .exec(),
      this.model.countDocuments(scoped).exec(),
    ]);
    return { items, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  protected count(filter: QueryFilter<T>): Promise<number> {
    return this.model.countDocuments(this.scope(filter)).exec();
  }

  protected async exists(filter: QueryFilter<T>): Promise<boolean> {
    return (await this.model.exists(this.scope(filter)).exec()) !== null;
  }

  /**
   * Update có điều kiện trên 1 document. Trả `true` nếu document thật sự bị sửa —
   * dùng cho update atomic kiểu "chỉ tick khi chưa done" để chống cộng đếm 2 lần.
   */
  protected async updateOne(
    filter: QueryFilter<T>,
    update: UpdateQuery<T>,
    session?: ClientSession,
  ): Promise<boolean> {
    const result = await this.model
      .updateOne(this.scope(filter), update, { runValidators: true, session })
      .exec();
    return result.modifiedCount === 1;
  }

  /** Trả số document bị sửa. */
  protected async updateMany(
    filter: QueryFilter<T>,
    update: UpdateQuery<T>,
    session?: ClientSession,
  ): Promise<number> {
    const result = await this.model
      .updateMany(this.scope(filter), update, { runValidators: true, session })
      .exec();
    return result.modifiedCount;
  }

  /** Xoá cứng, trả số document bị xoá. */
  protected async deleteMany(
    filter: QueryFilter<T>,
    session?: ClientSession,
  ): Promise<number> {
    const result = await this.model
      .deleteMany(this.scope(filter), { session })
      .exec();
    return result.deletedCount;
  }

  /** `scope()` không tự áp vào pipeline — tự thêm `$match` phù hợp ở stage đầu. */
  protected aggregate<R>(
    pipeline: PipelineStage[],
    session?: ClientSession,
  ): Promise<R[]> {
    return this.model
      .aggregate<R>(pipeline)
      .session(session ?? null)
      .exec();
  }
}
