import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { ErrorCode } from '../enums/error-code.enum.js';
import { AppException } from '../errors/app.exception.js';
import type { AccessTokenPayload, AuthUser } from '../types/auth-user.js';

export type AuthenticatedRequest = Request & { user?: AuthUser };

/**
 * Xác thực access token ở header `Authorization: Bearer <token>`.
 * Stateless: chỉ kiểm chữ ký + hạn, không tra DB (sau logout token cũ còn sống tới khi hết hạn).
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly jwtService: JwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const [scheme, token] = request.headers.authorization?.split(' ') ?? [];
    if (scheme !== 'Bearer' || !token)
      throw new AppException(ErrorCode.UNAUTHORIZED);

    const payload = await this.jwtService
      .verifyAsync<AccessTokenPayload>(token)
      .catch(() => null);
    if (typeof payload?.sub !== 'string' || typeof payload.sid !== 'string') {
      throw new AppException(ErrorCode.UNAUTHORIZED);
    }

    request.user = { userId: payload.sub, sessionId: payload.sid };
    return true;
  }
}
