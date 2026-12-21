import { HttpException } from '@nestjs/common';
import { ErrorCode } from '../enums/error-code.enum.js';
import { ERROR_MESSAGES } from './error-messages.js';

/** Lỗi nghiệp vụ duy nhất service được throw. GlobalExceptionFilter chuẩn hoá ra response. */
export class AppException extends HttpException {
  constructor(
    readonly code: ErrorCode,
    readonly details?: unknown,
  ) {
    super(ERROR_MESSAGES[code].message, ERROR_MESSAGES[code].status);
  }
}
