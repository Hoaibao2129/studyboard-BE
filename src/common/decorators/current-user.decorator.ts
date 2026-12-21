import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { AuthenticatedRequest } from '../guards/jwt-auth.guard.js';
import type { AuthUser } from '../types/auth-user.js';

/** User của access token. Chỉ dùng trên route có `@UseGuards(JwtAuthGuard)`. */
export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthUser => {
    const user = ctx.switchToHttp().getRequest<AuthenticatedRequest>().user;
    if (!user)
      throw new Error('CurrentUser used on a route without JwtAuthGuard');
    return user;
  },
);
