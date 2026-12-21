import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Types } from 'mongoose';
import type { Env } from '../../common/config/env.schema.js';
import type { LeanDoc } from '../../common/database/base.repository.js';
import { ErrorCode } from '../../common/enums/error-code.enum.js';
import { AppException } from '../../common/errors/app.exception.js';
import type {
  AccessTokenPayload,
  AuthUser,
} from '../../common/types/auth-user.js';
import type { SessionDevice } from '../sessions/schemas/session.schema.js';
import { SessionsService } from '../sessions/sessions.service.js';
import { UserStatus } from '../users/enums/user-status.enum.js';
import type { User } from '../users/schemas/user.schema.js';
import { UsersService, type UserResponse } from '../users/users.service.js';
import type { LoginDto } from './dto/login.dto.js';
import type { RefreshDto } from './dto/refresh.dto.js';
import type { RegisterDto } from './dto/register.dto.js';
import { PasswordHasher } from './password-hasher.js';
import {
  generateRefreshToken,
  hashRefreshSecret,
  parseRefreshToken,
} from './refresh-token.js';

const DAY_MS = 86_400_000;

export interface AuthResponse {
  user: UserResponse;
  accessToken: string;
  refreshToken: string;
  /** Số giây sống của access token. */
  expiresIn: number;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly sessionsService: SessionsService,
    private readonly passwordHasher: PasswordHasher,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async register(
    dto: RegisterDto,
    device: SessionDevice,
  ): Promise<AuthResponse> {
    if (await this.usersService.existsByEmail(dto.email)) {
      throw new AppException(ErrorCode.USER_EMAIL_EXISTED);
    }
    const user = await this.usersService.createWithPassword({
      email: dto.email,
      name: dto.name,
      passwordHash: await this.passwordHasher.hash(dto.password),
    });
    return this.startSession(user, device);
  }

  async login(dto: LoginDto, device: SessionDevice): Promise<AuthResponse> {
    const user = await this.usersService.findByEmailWithPassword(dto.email);
    const valid =
      !!user?.password_hash &&
      (await this.passwordHasher.verify(dto.password, user.password_hash));
    // Sai email hay sai mật khẩu đều trả cùng một lỗi (BR-03).
    if (!user || !valid)
      throw new AppException(ErrorCode.AUTH_INVALID_CREDENTIALS);
    this.assertActive(user);

    await this.usersService.touchLastLogin(user._id);
    return this.startSession(user, device);
  }

  async refresh(dto: RefreshDto): Promise<AuthResponse> {
    const parsed = parseRefreshToken(dto.refreshToken);
    if (!parsed) throw new AppException(ErrorCode.AUTH_INVALID_REFRESH_TOKEN);

    const session = await this.sessionsService.findActiveWithHash(
      parsed.sessionId,
    );
    if (!session) throw new AppException(ErrorCode.AUTH_INVALID_REFRESH_TOKEN);

    const presentedHash = hashRefreshSecret(parsed.secret);
    if (presentedHash !== session.refresh_token_hash) {
      // Token đã bị thay mà vẫn được dùng lại → nghi lộ token, thu hồi cả phiên (BR-06).
      await this.sessionsService.revoke(parsed.sessionId);
      throw new AppException(ErrorCode.AUTH_INVALID_REFRESH_TOKEN);
    }

    const user = await this.usersService.findById(session.user_id);
    if (!user) throw new AppException(ErrorCode.AUTH_INVALID_REFRESH_TOKEN);
    this.assertActive(user);

    const next = generateRefreshToken(parsed.sessionId);
    const rotated = await this.sessionsService.rotate(
      parsed.sessionId,
      presentedHash,
      next.secretHash,
      this.refreshExpiresAt(),
    );
    if (!rotated) throw new AppException(ErrorCode.AUTH_INVALID_REFRESH_TOKEN);

    return this.buildResponse(user, parsed.sessionId, next.token);
  }

  async logout(authUser: AuthUser): Promise<void> {
    await this.sessionsService.revoke(authUser.sessionId);
  }

  async me(userId: string): Promise<{ user: UserResponse }> {
    const user = await this.usersService.findById(userId);
    if (!user || user.status !== UserStatus.Active) {
      throw new AppException(ErrorCode.UNAUTHORIZED);
    }
    return { user: this.usersService.toResponse(user) };
  }

  private assertActive(user: LeanDoc<User>): void {
    if (user.status !== UserStatus.Active)
      throw new AppException(ErrorCode.AUTH_ACCOUNT_LOCKED);
  }

  private async startSession(
    user: LeanDoc<User>,
    device: SessionDevice,
  ): Promise<AuthResponse> {
    const sessionId = new Types.ObjectId();
    const { token, secretHash } = generateRefreshToken(sessionId);
    await this.sessionsService.create({
      sessionId,
      userId: user._id,
      refreshTokenHash: secretHash,
      device,
      expiresAt: this.refreshExpiresAt(),
    });
    return this.buildResponse(user, sessionId.toString(), token);
  }

  private async buildResponse(
    user: LeanDoc<User>,
    sessionId: string,
    refreshToken: string,
  ): Promise<AuthResponse> {
    const payload: AccessTokenPayload = {
      sub: user._id.toString(),
      sid: sessionId,
    };
    return {
      user: this.usersService.toResponse(user),
      accessToken: await this.jwtService.signAsync(payload),
      refreshToken,
      expiresIn: this.config.get('JWT_ACCESS_TTL', { infer: true }),
    };
  }

  private refreshExpiresAt(): Date {
    return new Date(
      Date.now() +
        this.config.get('REFRESH_TOKEN_TTL_DAYS', { infer: true }) * DAY_MS,
    );
  }
}
