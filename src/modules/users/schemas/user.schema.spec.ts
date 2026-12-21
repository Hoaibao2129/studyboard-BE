import { Error as MongooseError, Mongoose } from 'mongoose';
import { Role } from '../../../common/enums/role.enum.js';
import { UserStatus } from '../enums/user-status.enum.js';
import { User, UserSchema } from './user.schema.js';

const mongoose = new Mongoose();
const UserModel = mongoose.model(User.name, UserSchema);

/** Lỗi validate của document, `undefined` nếu hợp lệ. */
const validate = (doc: { validate(): Promise<void> }) =>
  doc.validate().then(
    () => undefined,
    (error: MongooseError.ValidationError) => error,
  );

describe('UserSchema', () => {
  it('lowercases email and applies defaults', async () => {
    const user = new UserModel({
      email: '  Bao@Example.COM ',
      display_name: 'Bảo',
    });

    expect(await validate(user)).toBeUndefined();
    expect(user.email).toBe('bao@example.com');
    expect(user.role).toBe(Role.User);
    expect(user.status).toBe(UserStatus.Active);
    expect(user.settings.locale).toBe('vi');
  });

  it('hides password_hash from queries by default', async () => {
    expect(UserSchema.path('password_hash').options.select).toBe(false);
  });

  it('uses a partial (not sparse) unique index for OAuth providers', async () => {
    const providerIndex = UserSchema.indexes().find(
      ([fields]) => 'auth_providers.provider' in fields,
    );
    expect(providerIndex?.[1]).toMatchObject({
      unique: true,
      partialFilterExpression: {
        'auth_providers.provider_user_id': { $exists: true },
      },
    });
  });
});
