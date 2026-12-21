import { HttpStatus } from '@nestjs/common';
import { ErrorCode } from '../enums/error-code.enum.js';

/** Chỗ duy nhất map mã lỗi → HTTP status + message. Thiếu mã nào là tsc báo lỗi. */
export const ERROR_MESSAGES: Record<
  ErrorCode,
  { status: HttpStatus; message: string }
> = {
  [ErrorCode.INTERNAL_ERROR]: {
    status: HttpStatus.INTERNAL_SERVER_ERROR,
    message: 'Đã có lỗi xảy ra, vui lòng thử lại sau',
  },
  [ErrorCode.BAD_REQUEST]: {
    status: HttpStatus.BAD_REQUEST,
    message: 'Yêu cầu không hợp lệ',
  },
  [ErrorCode.VALIDATION_FAILED]: {
    status: HttpStatus.BAD_REQUEST,
    message: 'Dữ liệu không hợp lệ',
  },
  [ErrorCode.UNAUTHORIZED]: {
    status: HttpStatus.UNAUTHORIZED,
    message: 'Vui lòng đăng nhập',
  },
  [ErrorCode.FORBIDDEN]: {
    status: HttpStatus.FORBIDDEN,
    message: 'Bạn không có quyền thực hiện thao tác này',
  },
  [ErrorCode.NOT_FOUND]: {
    status: HttpStatus.NOT_FOUND,
    message: 'Không tìm thấy dữ liệu',
  },
  [ErrorCode.DUPLICATE_RESOURCE]: {
    status: HttpStatus.CONFLICT,
    message: 'Dữ liệu đã tồn tại',
  },
  [ErrorCode.INVALID_ID]: {
    status: HttpStatus.BAD_REQUEST,
    message: 'Id không hợp lệ',
  },
  [ErrorCode.USER_EMAIL_EXISTED]: {
    status: HttpStatus.CONFLICT,
    message: 'Email đã được sử dụng',
  },
  [ErrorCode.AUTH_INVALID_CREDENTIALS]: {
    status: HttpStatus.UNAUTHORIZED,
    message: 'Email hoặc mật khẩu không đúng',
  },
  [ErrorCode.AUTH_INVALID_REFRESH_TOKEN]: {
    status: HttpStatus.UNAUTHORIZED,
    message: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn',
  },
  [ErrorCode.AUTH_ACCOUNT_LOCKED]: {
    status: HttpStatus.FORBIDDEN,
    message: 'Tài khoản đã bị khoá',
  },
};
