import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { Error as MongooseError } from 'mongoose';
import { ErrorCode } from '../enums/error-code.enum.js';
import { AppException } from '../errors/app.exception.js';
import { ERROR_MESSAGES } from '../errors/error-messages.js';

export interface ErrorResponseBody {
  statusCode: number;
  code: ErrorCode;
  message: string;
  details: unknown;
  path: string;
  timestamp: string;
}

interface NormalizedError {
  status: number;
  code: ErrorCode;
  details: unknown;
}

const HTTP_STATUS_TO_CODE: Partial<Record<number, ErrorCode>> = {
  [HttpStatus.BAD_REQUEST]: ErrorCode.BAD_REQUEST,
  [HttpStatus.UNAUTHORIZED]: ErrorCode.UNAUTHORIZED,
  [HttpStatus.FORBIDDEN]: ErrorCode.FORBIDDEN,
  [HttpStatus.NOT_FOUND]: ErrorCode.NOT_FOUND,
  [HttpStatus.CONFLICT]: ErrorCode.DUPLICATE_RESOURCE,
};

/** Lỗi duplicate key của MongoDB (MongoServerError / MongoBulkWriteError) — nhận theo hình dạng, không import driver. */
function isDuplicateKeyError(
  error: unknown,
): error is { code: 11000; keyValue?: Record<string, unknown> } {
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as { code?: unknown }).code === 11000
  );
}

/**
 * Chuẩn hoá MỌI lỗi về một format (docs/convention-code.md mục 11).
 * Lỗi gốc của DB / thư viện chỉ được ghi log, không bao giờ trả ra client.
 */
@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const request = ctx.getRequest<Request>();
    const response = ctx.getResponse<Response>();

    const { status, code, details } = this.normalize(exception);
    this.log(exception, status, request);

    const body: ErrorResponseBody = {
      statusCode: status,
      code,
      message: ERROR_MESSAGES[code].message,
      details: details ?? null,
      path: request.url,
      timestamp: new Date().toISOString(),
    };
    response.status(status).json(body);
  }

  normalize(exception: unknown): NormalizedError {
    if (exception instanceof AppException) {
      return {
        status: exception.getStatus(),
        code: exception.code,
        details: exception.details,
      };
    }
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const code =
        HTTP_STATUS_TO_CODE[status] ??
        (status >= 500 ? ErrorCode.INTERNAL_ERROR : ErrorCode.BAD_REQUEST);
      return { status, code, details: null };
    }
    if (isDuplicateKeyError(exception)) {
      return {
        status: HttpStatus.CONFLICT,
        code: ErrorCode.DUPLICATE_RESOURCE,
        details: { fields: Object.keys(exception.keyValue ?? {}) },
      };
    }
    if (exception instanceof MongooseError.CastError) {
      return {
        status: HttpStatus.BAD_REQUEST,
        code: ErrorCode.INVALID_ID,
        details: null,
      };
    }
    if (exception instanceof MongooseError.ValidationError) {
      return {
        status: HttpStatus.BAD_REQUEST,
        code: ErrorCode.VALIDATION_FAILED,
        details: Object.values(exception.errors).map((e) => ({
          field: e.path,
          message: e.message,
        })),
      };
    }
    return {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      code: ErrorCode.INTERNAL_ERROR,
      details: null,
    };
  }

  private log(exception: unknown, status: number, request: Request): void {
    const where = `${request.method} ${request.url}`;
    if (status >= 500) {
      this.logger.error(
        `${where} → ${status}`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    } else {
      this.logger.warn(
        `${where} → ${status} ${exception instanceof Error ? exception.message : ''}`,
      );
    }
  }
}
