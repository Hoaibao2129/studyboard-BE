import { jest } from '@jest/globals';
import type { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Types } from 'mongoose';
import type { LeanDoc } from '../../common/database/base.repository.js';
import type { Env } from '../../common/config/env.schema.js';
import { ErrorCode } from '../../common/enums/error-code.enum.js';
import { AppException } from '../../common/errors/app.exception.js';
import type { AccessTokenPayload } from '../../common/types/auth-user.js';
import type { Session } from '../sessions/schemas/session.schema.js';
import type { SessionsService } from '../sessions/sessions.service.js';
import { UserStatus } from '../users/enums/user-status.enum.js';
import type { User } from '../users/schemas/user.schema.js';
import { UsersService } from '../users/users.service.js';
import { AuthService } from './auth.service.js';
import { PasswordHasher } from './password-hasher.js';
import { generateRefreshToken, parseRefreshToken } from './refresh-token.js';

const SECRET = 's'.repeat(32);
const ENV: Partial<Env> = { JWT_ACCESS_TTL: 900, REFRESH_TOKEN_TTL_DAYS: 30 };
const DEVICE = { user_agent: 'jest', ip: '127.0.0.1' };
const hasher = new PasswordHasher();

let passwordHash: string;
beforeAll(async () => {
  passwordHash = await hasher.hash('matkhau123');
});

function makeUser(patch: Partial<LeanDoc<User>> = {}): LeanDoc<User> {
  return {
    _id: new Types.ObjectId(),
    email: 'bao@example.com',
    display_name: 'Hoài Bảo',
    password_hash: passwordHash,
    status: UserStatus.Active,
    ...patch,
  } as LeanDoc<User>;
}

function setup() {
  const users = {
    existsByEmail: jest.fn<UsersService['existsByEmail']>(),
    createWithPassword: jest.fn<UsersService['createWithPassword']>(),
    findByEmailWithPassword: jest.fn<UsersService['findByEmailWithPassword']>(),
    findById: jest.fn<UsersService['findById']>(),
    touchLastLogin: jest.fn<UsersService['touchLastLogin']>(),
    // dùng mapper thật
    toResponse: (user: LeanDoc<User>) =>
      UsersService.prototype.toResponse.call(null, user),
  };
  const sessions = {
    create: jest.fn<SessionsService['create']>(),
    findActiveWithHash: jest.fn<SessionsService['findActiveWithHash']>(),
    rotate: jest.fn<SessionsService['rotate']>(),
    revoke: jest.fn<SessionsService['revoke']>(),
  };
  const jwt = new JwtService({
    secret: SECRET,
    signOptions: { expiresIn: 900 },
  });
  const config = {
    get: (key: keyof Env) => ENV[key],
  } as unknown as ConfigService<Env, true>;
  const service = new AuthService(
    users as unknown as UsersService,
    sessions as unknown as SessionsService,
    hasher,
    jwt,
    config,
  );
  return { users, sessions, jwt, service };
}

async function expectAppError(promise: Promise<unknown>, code: ErrorCode) {
  const error = await promise.catch((e: unknown) => e);
  expect(error).toBeInstanceOf(AppException);
  expect((error as AppException).code).toBe(code);
}

/** Session đang lưu trong DB tương ứng với 1 refresh token. */
function activeSessionFor(
  token: string,
  userId: Types.ObjectId,
  secretHash: string,
) {
  const { sessionId } = parseRefreshToken(token)!;
  return {
    _id: new Types.ObjectId(sessionId),
    user_id: userId,
    refresh_token_hash: secretHash,
  } as LeanDoc<Session>;
}

describe('AuthService.register', () => {
  it('[AC-AUTH-01] creates the user with a hashed password and returns tokens', async () => {
    const { users, sessions, jwt, service } = setup();
    users.existsByEmail.mockResolvedValue(false);
    const created = makeUser();
    users.createWithPassword.mockResolvedValue(created);

    const result = await service.register(
      { email: 'bao@example.com', password: 'matkhau123', name: 'Hoài Bảo' },
      DEVICE,
    );

    const input = users.createWithPassword.mock.calls[0]![0];
    expect(input.passwordHash).not.toBe('matkhau123');
    await expect(hasher.verify('matkhau123', input.passwordHash)).resolves.toBe(
      true,
    );

    expect(result.user).toEqual({
      _id: created._id.toString(),
      email: 'bao@example.com',
      name: 'Hoài Bảo',
    });
    expect(result.expiresIn).toBe(900);
    const payload = await jwt.verifyAsync<AccessTokenPayload>(
      result.accessToken,
    );
    expect(payload.sub).toBe(created._id.toString());

    const session = sessions.create.mock.calls[0]![0];
    expect(payload.sid).toBe(session.sessionId.toString());
    expect(parseRefreshToken(result.refreshToken)?.sessionId).toBe(
      session.sessionId.toString(),
    );
    expect(session.refreshTokenHash).not.toContain(
      parseRefreshToken(result.refreshToken)!.secret,
    );
    expect(session.device).toEqual(DEVICE);
  });

  it('[AC-AUTH-02] rejects an email that is already used', async () => {
    const { users, service } = setup();
    users.existsByEmail.mockResolvedValue(true);

    await expectAppError(
      service.register(
        { email: 'bao@example.com', password: 'matkhau123', name: 'B' },
        DEVICE,
      ),
      ErrorCode.USER_EMAIL_EXISTED,
    );
    expect(users.createWithPassword).not.toHaveBeenCalled();
  });
});

describe('AuthService.login', () => {
  it('[AC-AUTH-04] returns tokens, updates last_login_at and creates a session', async () => {
    const { users, sessions, service } = setup();
    const user = makeUser();
    users.findByEmailWithPassword.mockResolvedValue(user);

    const result = await service.login(
      { email: 'bao@example.com', password: 'matkhau123' },
      DEVICE,
    );

    expect(result.user.email).toBe('bao@example.com');
    expect(users.touchLastLogin).toHaveBeenCalledWith(user._id);
    expect(sessions.create).toHaveBeenCalledTimes(1);
  });

  it('[AC-AUTH-05] wrong password and unknown email give the same error', async () => {
    const { users, service } = setup();
    users.findByEmailWithPassword.mockResolvedValueOnce(makeUser());
    await expectAppError(
      service.login(
        { email: 'bao@example.com', password: 'sai-mat-khau' },
        DEVICE,
      ),
      ErrorCode.AUTH_INVALID_CREDENTIALS,
    );

    users.findByEmailWithPassword.mockResolvedValueOnce(null);
    await expectAppError(
      service.login(
        { email: 'nobody@example.com', password: 'matkhau123' },
        DEVICE,
      ),
      ErrorCode.AUTH_INVALID_CREDENTIALS,
    );
  });

  it('[AC-AUTH-05] user without a password (OAuth only) cannot log in with a password', async () => {
    const { users, service } = setup();
    users.findByEmailWithPassword.mockResolvedValue(
      makeUser({ password_hash: null }),
    );

    await expectAppError(
      service.login(
        { email: 'bao@example.com', password: 'matkhau123' },
        DEVICE,
      ),
      ErrorCode.AUTH_INVALID_CREDENTIALS,
    );
  });

  it('[AC-AUTH-06] locked user → AUTH_ACCOUNT_LOCKED, no session', async () => {
    const { users, sessions, service } = setup();
    users.findByEmailWithPassword.mockResolvedValue(
      makeUser({ status: UserStatus.Locked }),
    );

    await expectAppError(
      service.login(
        { email: 'bao@example.com', password: 'matkhau123' },
        DEVICE,
      ),
      ErrorCode.AUTH_ACCOUNT_LOCKED,
    );
    expect(sessions.create).not.toHaveBeenCalled();
  });
});

describe('AuthService.refresh', () => {
  it('[AC-AUTH-07] rotates the refresh token and returns a new pair', async () => {
    const { users, sessions, jwt, service } = setup();
    const user = makeUser();
    const sessionId = new Types.ObjectId();
    const { token, secretHash } = generateRefreshToken(sessionId);
    sessions.findActiveWithHash.mockResolvedValue(
      activeSessionFor(token, user._id, secretHash),
    );
    users.findById.mockResolvedValue(user);
    sessions.rotate.mockResolvedValue(true);

    const result = await service.refresh({ refreshToken: token });

    expect(result.refreshToken).not.toBe(token);
    expect(parseRefreshToken(result.refreshToken)?.sessionId).toBe(
      sessionId.toString(),
    );
    const [id, currentHash, nextHash, expiresAt] =
      sessions.rotate.mock.calls[0]!;
    expect(id).toBe(sessionId.toString());
    expect(currentHash).toBe(secretHash);
    expect(nextHash).not.toBe(secretHash);
    expect(expiresAt.getTime()).toBeGreaterThan(Date.now() + 29 * 86_400_000);
    expect(
      (await jwt.verifyAsync<AccessTokenPayload>(result.accessToken)).sid,
    ).toBe(sessionId.toString());
  });

  it('[AC-AUTH-07] reusing a replaced refresh token revokes the whole session', async () => {
    const { sessions, service } = setup();
    const sessionId = new Types.ObjectId();
    const old = generateRefreshToken(sessionId);
    const current = generateRefreshToken(sessionId);
    sessions.findActiveWithHash.mockResolvedValue(
      activeSessionFor(old.token, new Types.ObjectId(), current.secretHash),
    );

    await expectAppError(
      service.refresh({ refreshToken: old.token }),
      ErrorCode.AUTH_INVALID_REFRESH_TOKEN,
    );
    expect(sessions.revoke).toHaveBeenCalledWith(sessionId.toString());
    expect(sessions.rotate).not.toHaveBeenCalled();
  });

  it('[AC-AUTH-07] losing a concurrent rotation → AUTH_INVALID_REFRESH_TOKEN', async () => {
    const { users, sessions, service } = setup();
    const user = makeUser();
    const { token, secretHash } = generateRefreshToken(new Types.ObjectId());
    sessions.findActiveWithHash.mockResolvedValue(
      activeSessionFor(token, user._id, secretHash),
    );
    users.findById.mockResolvedValue(user);
    sessions.rotate.mockResolvedValue(false);

    await expectAppError(
      service.refresh({ refreshToken: token }),
      ErrorCode.AUTH_INVALID_REFRESH_TOKEN,
    );
  });

  it('[AC-AUTH-08] malformed token or missing / expired / revoked session → AUTH_INVALID_REFRESH_TOKEN', async () => {
    const { sessions, service } = setup();
    await expectAppError(
      service.refresh({ refreshToken: 'garbage' }),
      ErrorCode.AUTH_INVALID_REFRESH_TOKEN,
    );
    expect(sessions.findActiveWithHash).not.toHaveBeenCalled();

    sessions.findActiveWithHash.mockResolvedValue(null);
    const { token } = generateRefreshToken(new Types.ObjectId());
    await expectAppError(
      service.refresh({ refreshToken: token }),
      ErrorCode.AUTH_INVALID_REFRESH_TOKEN,
    );
  });

  it('[AC-AUTH-06] locked user cannot refresh', async () => {
    const { users, sessions, service } = setup();
    const user = makeUser({ status: UserStatus.Locked });
    const { token, secretHash } = generateRefreshToken(new Types.ObjectId());
    sessions.findActiveWithHash.mockResolvedValue(
      activeSessionFor(token, user._id, secretHash),
    );
    users.findById.mockResolvedValue(user);

    await expectAppError(
      service.refresh({ refreshToken: token }),
      ErrorCode.AUTH_ACCOUNT_LOCKED,
    );
    expect(sessions.rotate).not.toHaveBeenCalled();
  });
});

describe('AuthService.logout / me', () => {
  it('[AC-AUTH-09] logout revokes the session of the access token', async () => {
    const { sessions, service } = setup();
    await service.logout({ userId: 'u1', sessionId: 's1' });
    expect(sessions.revoke).toHaveBeenCalledWith('s1');
  });

  it('[AC-AUTH-10] me returns the current user', async () => {
    const { users, service } = setup();
    const user = makeUser();
    users.findById.mockResolvedValue(user);

    await expect(service.me(user._id.toString())).resolves.toEqual({
      user: {
        _id: user._id.toString(),
        email: 'bao@example.com',
        name: 'Hoài Bảo',
      },
    });
  });

  it('[AC-AUTH-11] me for a deleted or locked user → UNAUTHORIZED', async () => {
    const { users, service } = setup();
    users.findById.mockResolvedValueOnce(null);
    await expectAppError(service.me('u1'), ErrorCode.UNAUTHORIZED);

    users.findById.mockResolvedValueOnce(
      makeUser({ status: UserStatus.Locked }),
    );
    await expectAppError(service.me('u1'), ErrorCode.UNAUTHORIZED);
  });
});
