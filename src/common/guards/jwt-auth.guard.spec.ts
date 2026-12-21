import type { ExecutionContext } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ErrorCode } from '../enums/error-code.enum.js';
import { AppException } from '../errors/app.exception.js';
import { type AuthenticatedRequest, JwtAuthGuard } from './jwt-auth.guard.js';

const jwt = new JwtService({ secret: 's'.repeat(32) });
const guard = new JwtAuthGuard(jwt);

function context(authorization?: string) {
  const request = { headers: { authorization } } as AuthenticatedRequest;
  const ctx = {
    switchToHttp: () => ({ getRequest: () => request }),
  } as ExecutionContext;
  return { ctx, request };
}

async function expectUnauthorized(promise: Promise<unknown>) {
  const error = await promise.catch((e: unknown) => e);
  expect(error).toBeInstanceOf(AppException);
  expect((error as AppException).code).toBe(ErrorCode.UNAUTHORIZED);
}

describe('JwtAuthGuard', () => {
  it('[AC-AUTH-10] valid token → attaches userId and sessionId', async () => {
    const token = await jwt.signAsync(
      { sub: 'u1', sid: 's1' },
      { expiresIn: 60 },
    );
    const { ctx, request } = context(`Bearer ${token}`);

    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(request.user).toEqual({ userId: 'u1', sessionId: 's1' });
  });

  it('[AC-AUTH-11] missing or non-Bearer header → UNAUTHORIZED', async () => {
    await expectUnauthorized(guard.canActivate(context().ctx));
    await expectUnauthorized(guard.canActivate(context('Basic abc').ctx));
  });

  it('[AC-AUTH-11] wrong signature → UNAUTHORIZED', async () => {
    const other = new JwtService({ secret: 'o'.repeat(32) });
    const token = await other.signAsync({ sub: 'u1', sid: 's1' });
    await expectUnauthorized(guard.canActivate(context(`Bearer ${token}`).ctx));
  });

  it('[AC-AUTH-11] expired token → UNAUTHORIZED', async () => {
    const token = await jwt.signAsync({
      sub: 'u1',
      sid: 's1',
      exp: Math.floor(Date.now() / 1000) - 10,
    });
    await expectUnauthorized(guard.canActivate(context(`Bearer ${token}`).ctx));
  });

  it('token without sid → UNAUTHORIZED', async () => {
    const token = await jwt.signAsync({ sub: 'u1' });
    await expectUnauthorized(guard.canActivate(context(`Bearer ${token}`).ctx));
  });
});
