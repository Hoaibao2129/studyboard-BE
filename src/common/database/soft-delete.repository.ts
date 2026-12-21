import type { ClientSession, QueryFilter } from 'mongoose';
import { BaseRepository, type EntityId } from './base.repository.js';

export interface SoftDeletable {
  deleted_at: Date | null;
}

/**
 * Repository cho collection có xoá mềm (`deleted_at`, null = chưa xoá).
 * Mọi truy vấn kế thừa từ BaseRepository tự bỏ qua bản ghi đã xoá.
 * Cần đọc cả bản ghi đã xoá (vd. thùng rác) → dùng `this.model` trực tiếp trong repository con.
 */
export abstract class SoftDeleteRepository<
  T extends SoftDeletable,
> extends BaseRepository<T> {
  protected override scope(filter: QueryFilter<T>): QueryFilter<T> {
    return { ...filter, deleted_at: null } as QueryFilter<T>;
  }

  /** `true` nếu bản ghi đang tồn tại và vừa bị xoá mềm. */
  softDeleteById(id: EntityId, session?: ClientSession): Promise<boolean> {
    return this.updateOne(
      this.byId(id),
      { $set: { deleted_at: new Date() } },
      session,
    );
  }

  /** `true` nếu bản ghi đang ở trạng thái đã xoá và vừa được khôi phục. */
  async restoreById(id: EntityId, session?: ClientSession): Promise<boolean> {
    const result = await this.model
      .updateOne(
        { _id: id, deleted_at: { $ne: null } } as QueryFilter<T>,
        { $set: { deleted_at: null } },
        { session },
      )
      .exec();
    return result.modifiedCount === 1;
  }
}
