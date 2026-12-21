import { jest } from '@jest/globals';
import {
  GUARDS_METADATA,
  HTTP_CODE_METADATA,
} from '@nestjs/common/constants.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { AuthController } from './auth.controller.js';
import type { AuthResponse, AuthService } from './auth.service.js';

function setup() {
  const service = {
    register: jest.fn<AuthService['register']>(),
    login: jest.fn<AuthService['login']>(),
    refresh: jest.fn<AuthService['refresh']>(),
    logout: jest.fn<AuthService['logout']>(),
    me: jest.fn<AuthService['me']>(),
  };
  return {
    service,
    controller: new AuthController(service as unknown as AuthService),
  };
}

const RESPONSE = { accessToken: 'a' } as AuthResponse;
const meta = (key: string, handler: keyof AuthController) =>
  Reflect.getMetadata(key, AuthController.prototype[handler]) as unknown;

describe('AuthController', () => {
  it('[AC-AUTH-01] register forwards body and device', async () => {
    const { service, controller } = setup();
    service.register.mockResolvedValue(RESPONSE);
    const body = {
      email: 'bao@example.com',
      password: 'matkhau123',
      name: 'Bảo',
    };

    await expect(
      controller.register(body, 'x'.repeat(600), '127.0.0.1'),
    ).resolves.toBe(RESPONSE);

    expect(service.register).toHaveBeenCalledWith(body, {
      user_agent: 'x'.repeat(500),
      ip: '127.0.0.1',
    });
  });

  it('[AC-AUTH-04] login returns 200 and passes a null device when headers are missing', async () => {
    const { service, controller } = setup();
    service.login.mockResolvedValue(RESPONSE);

    await controller.login(
      { email: 'a@b.co', password: 'x' },
      undefined,
      undefined,
    );

    expect(service.login).toHaveBeenCalledWith(
      { email: 'a@b.co', password: 'x' },
      { user_agent: null, ip: null },
    );
    expect(meta(HTTP_CODE_METADATA, 'login')).toBe(200);
  });

  it('[AC-AUTH-07] refresh forwards the body with 200', async () => {
    const { service, controller } = setup();
    service.refresh.mockResolvedValue(RESPONSE);

    await controller.refresh({ refreshToken: 't' });

    expect(service.refresh).toHaveBeenCalledWith({ refreshToken: 't' });
    expect(meta(HTTP_CODE_METADATA, 'refresh')).toBe(200);
  });

  it('[AC-AUTH-09] logout is guarded, returns 204 and revokes the current session', async () => {
    const { service, controller } = setup();
    service.logout.mockResolvedValue(undefined);

    await controller.logout({ userId: 'u1', sessionId: 's1' });

    expect(service.logout).toHaveBeenCalledWith({
      userId: 'u1',
      sessionId: 's1',
    });
    expect(meta(HTTP_CODE_METADATA, 'logout')).toBe(204);
    expect(meta(GUARDS_METADATA, 'logout')).toEqual([JwtAuthGuard]);
  });

  it('[AC-AUTH-10] [AC-AUTH-11] me is guarded and uses the user id from the token', async () => {
    const { service, controller } = setup();
    service.me.mockResolvedValue({
      user: { _id: 'u1', email: 'a@b.co', name: 'A' },
    });

    await controller.me({ userId: 'u1', sessionId: 's1' });

    expect(service.me).toHaveBeenCalledWith('u1');
    expect(meta(GUARDS_METADATA, 'me')).toEqual([JwtAuthGuard]);
  });

  it('[AC-AUTH-01] register / login / refresh are public', () => {
    for (const handler of ['register', 'login', 'refresh'] as const) {
      expect(meta(GUARDS_METADATA, handler)).toBeUndefined();
    }
  });
});
