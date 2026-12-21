import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import {
  Schema as MongooseSchema,
  type HydratedDocument,
  Types,
} from 'mongoose';
import {
  CREATED_ONLY_SCHEMA_OPTIONS,
  EMBEDDED_NO_ID_OPTIONS,
} from '../../../common/database/schema-options.js';
import { User } from '../../users/schemas/user.schema.js';

@Schema(EMBEDDED_NO_ID_OPTIONS)
export class SessionDevice {
  @Prop({ type: String, default: null, maxlength: 500 })
  user_agent: string | null;

  @Prop({ type: String, default: null, maxlength: 45 })
  ip: string | null;
}
export const SessionDeviceSchema = SchemaFactory.createForClass(SessionDevice);

/**
 * Một lần đăng nhập trên một thiết bị. Refresh token gửi cho client phải mang `_id` của session
 * (vd. claim `sid`) để khi token không khớp hash hiện tại thì biết session nào cần thu hồi.
 */
@Schema({ ...CREATED_ONLY_SCHEMA_OPTIONS, collection: 'sessions' })
export class Session {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: User.name, required: true })
  user_id: Types.ObjectId;

  /** Chỉ lưu hash, không lưu token gốc. Ẩn mặc định. */
  @Prop({ required: true, select: false })
  refresh_token_hash: string;

  @Prop({ type: SessionDeviceSchema, default: () => ({}) })
  device: SessionDevice;

  @Prop({ type: Date, default: Date.now })
  last_used_at: Date;

  @Prop({ type: Date, required: true })
  expires_at: Date;

  /** Đăng xuất = set thời điểm. */
  @Prop({ type: Date, default: null })
  revoked_at: Date | null;

  created_at: Date;
}

export type SessionDocument = HydratedDocument<Session>;
export const SessionSchema = SchemaFactory.createForClass(Session);

SessionSchema.index({ user_id: 1, revoked_at: 1 });
SessionSchema.index({ expires_at: 1 }, { expireAfterSeconds: 0 });
