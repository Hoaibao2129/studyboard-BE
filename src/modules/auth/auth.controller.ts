import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Ip,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import type { AuthUser } from '../../common/types/auth-user.js';
import type { SessionDevice } from '../sessions/schemas/session.schema.js';
import { AuthService } from './auth.service.js';
import { type LoginDto, LoginSchema } from './dto/login.dto.js';
import { type RefreshDto, RefreshSchema } from './dto/refresh.dto.js';
import { type RegisterDto, RegisterSchema } from './dto/register.dto.js';

const USER_AGENT_MAX = 500;

function toDevice(
  userAgent: string | undefined,
  ip: string | undefined,
): SessionDevice {
  return {
    user_agent: userAgent?.slice(0, USER_AGENT_MAX) ?? null,
    ip: ip ?? null,
  };
}

const AUTH_RESPONSE_DOC = {
  description:
    '{ user: { _id, email, name }, accessToken, refreshToken, expiresIn }',
};

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  @ApiOperation({ summary: 'Đăng ký tài khoản và đăng nhập luôn' })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['email', 'password', 'name'],
      properties: {
        email: { type: 'string', format: 'email' },
        password: { type: 'string', minLength: 8, maxLength: 72 },
        name: { type: 'string', minLength: 1, maxLength: 100 },
      },
    },
  })
  @ApiResponse({ status: 201, ...AUTH_RESPONSE_DOC })
  @ApiResponse({ status: 400, description: 'VALIDATION_FAILED' })
  @ApiResponse({ status: 409, description: 'USER_EMAIL_EXISTED' })
  register(
    @Body({ schema: RegisterSchema }) body: RegisterDto,
    @Headers('user-agent') userAgent: string | undefined,
    @Ip() ip: string | undefined,
  ) {
    return this.authService.register(body, toDevice(userAgent, ip));
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Đăng nhập bằng email + mật khẩu' })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['email', 'password'],
      properties: {
        email: { type: 'string', format: 'email' },
        password: { type: 'string' },
      },
    },
  })
  @ApiResponse({ status: 200, ...AUTH_RESPONSE_DOC })
  @ApiResponse({ status: 401, description: 'AUTH_INVALID_CREDENTIALS' })
  @ApiResponse({ status: 403, description: 'AUTH_ACCOUNT_LOCKED' })
  login(
    @Body({ schema: LoginSchema }) body: LoginDto,
    @Headers('user-agent') userAgent: string | undefined,
    @Ip() ip: string | undefined,
  ) {
    return this.authService.login(body, toDevice(userAgent, ip));
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Đổi refresh token lấy cặp token mới (token cũ hết hiệu lực)',
  })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['refreshToken'],
      properties: { refreshToken: { type: 'string' } },
    },
  })
  @ApiResponse({ status: 200, ...AUTH_RESPONSE_DOC })
  @ApiResponse({ status: 401, description: 'AUTH_INVALID_REFRESH_TOKEN' })
  @ApiResponse({ status: 403, description: 'AUTH_ACCOUNT_LOCKED' })
  refresh(@Body({ schema: RefreshSchema }) body: RefreshDto) {
    return this.authService.refresh(body);
  }

  @Post('logout')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Đăng xuất phiên hiện tại' })
  @ApiResponse({ status: 204 })
  @ApiResponse({ status: 401, description: 'UNAUTHORIZED' })
  logout(@CurrentUser() user: AuthUser) {
    return this.authService.logout(user);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'User đang đăng nhập' })
  @ApiResponse({ status: 200, description: '{ user: { _id, email, name } }' })
  @ApiResponse({ status: 401, description: 'UNAUTHORIZED' })
  me(@CurrentUser() user: AuthUser) {
    return this.authService.me(user.userId);
  }
}
