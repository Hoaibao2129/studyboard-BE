import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { HydratedDocument } from 'mongoose';
import { Role } from '../../../common/enums/role.enum.js';
import {
  BASE_SCHEMA_OPTIONS,
  EMBEDDED_NO_ID_OPTIONS,
} from '../../../common/database/schema-options.js';
import { AuthProvider } from '../enums/auth-provider.enum.js';
import { UserStatus } from '../enums/user-status.enum.js';

@Schema(EMBEDDED_NO_ID_OPTIONS)
export class UserAuthProvider {
  @Prop({ type: String, enum: AuthProvider, required: true })
  provider: AuthProvider;

  @Prop({ required: true, trim: true })
  provider_user_id: string;

  @Prop({ type: Date, default: Date.now })
  linked_at: Date;
}
export const UserAuthProviderSchema =
  SchemaFactory.createForClass(UserAuthProvider);

@Schema(EMBEDDED_NO_ID_OPTIONS)
export class UserSettings {
  @Prop({ default: 'vi' })
  locale: string;

  @Prop({ default: 'Asia/Ho_Chi_Minh' })
  timezone: string;
}
export const UserSettingsSchema = SchemaFactory.createForClass(UserSettings);

@Schema({ ...BASE_SCHEMA_OPTIONS, collection: 'users' })
export class User {
  @Prop({ required: true, lowercase: true, trim: true, maxlength: 254 })
  email: string;

  @Prop({ required: true, trim: true, minlength: 1, maxlength: 100 })
  display_name: string;

  @Prop({ type: String, default: null })
  avatar_url: string | null;

  /** null nếu chỉ đăng nhập qua OAuth. Không trả ra mặc định — cần thì `.select('+password_hash')`. */
  @Prop({ type: String, default: null, select: false })
  password_hash: string | null;

  @Prop({ type: [UserAuthProviderSchema], default: [] })
  auth_providers: UserAuthProvider[];

  @Prop({ type: String, enum: Role, default: Role.User })
  role: Role;

  @Prop({ type: String, enum: UserStatus, default: UserStatus.Active })
  status: UserStatus;

  @Prop({ type: UserSettingsSchema, default: () => ({}) })
  settings: UserSettings;

  @Prop({ type: Date, default: null })
  last_login_at: Date | null;

  created_at: Date;
  updated_at: Date;
}

export type UserDocument = HydratedDocument<User>;
export const UserSchema = SchemaFactory.createForClass(User);

UserSchema.index({ email: 1 }, { unique: true });
// partial thay vì sparse: user chưa liên kết provider nào (mảng rỗng) không bị đưa vào index unique.
UserSchema.index(
  { 'auth_providers.provider': 1, 'auth_providers.provider_user_id': 1 },
  {
    unique: true,
    partialFilterExpression: {
      'auth_providers.provider_user_id': { $exists: true },
    },
  },
);
