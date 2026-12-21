import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import {
  BaseRepository,
  type EntityId,
  type LeanDoc,
} from '../../common/database/base.repository.js';
import { User } from './schemas/user.schema.js';

@Injectable()
export class UsersRepository extends BaseRepository<User> {
  constructor(@InjectModel(User.name) userModel: Model<User>) {
    super(userModel);
  }

  existsByEmail(email: string): Promise<boolean> {
    return this.exists({ email });
  }

  /** Kèm `password_hash` (mặc định bị ẩn) — chỉ dùng cho đăng nhập. */
  findByEmailWithPassword(email: string): Promise<LeanDoc<User> | null> {
    return this.model
      .findOne({ email })
      .select('+password_hash')
      .lean<LeanDoc<User>>()
      .exec();
  }

  touchLastLogin(id: EntityId, at: Date): Promise<boolean> {
    return this.updateOne(this.byId(id), { $set: { last_login_at: at } });
  }
}
