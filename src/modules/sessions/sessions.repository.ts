import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import {
  BaseRepository,
  type EntityId,
  type LeanDoc,
} from '../../common/database/base.repository.js';
import { Session } from './schemas/session.schema.js';

@Injectable()
export class SessionsRepository extends BaseRepository<Session> {
  constructor(@InjectModel(Session.name) sessionModel: Model<Session>) {
    super(sessionModel);
  }

  /** Session chưa thu hồi, chưa hết hạn, kèm `refresh_token_hash` (mặc định bị ẩn). */
  findActiveWithHash(
    id: EntityId,
    now: Date,
  ): Promise<LeanDoc<Session> | null> {
    return this.model
      .findOne({ _id: id, revoked_at: null, expires_at: { $gt: now } })
      .select('+refresh_token_hash')
      .lean<LeanDoc<Session>>()
      .exec();
  }

  /** Chỉ ghi hash mới khi hash cũ còn khớp và session chưa bị thu hồi (chống 2 request refresh cùng lúc). */
  rotateRefreshToken(
    id: EntityId,
    currentHash: string,
    nextHash: string,
    expiresAt: Date,
    now: Date,
  ): Promise<boolean> {
    return this.updateOne(
      { _id: id, refresh_token_hash: currentHash, revoked_at: null },
      {
        $set: {
          refresh_token_hash: nextHash,
          expires_at: expiresAt,
          last_used_at: now,
        },
      },
    );
  }

  revokeById(id: EntityId, now: Date): Promise<boolean> {
    return this.updateOne(
      { _id: id, revoked_at: null },
      { $set: { revoked_at: now } },
    );
  }
}
