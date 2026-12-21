import { z } from 'zod';
import { EmailSchema } from '../../../common/utils/zod.js';
import { PASSWORD_MAX_LENGTH } from './register.dto.js';

/** Không kiểm độ dài tối thiểu ở login — tránh lộ luật mật khẩu, sai thì trả AUTH_INVALID_CREDENTIALS. */
export const LoginSchema = z.object({
  email: EmailSchema,
  password: z.string().min(1).max(PASSWORD_MAX_LENGTH),
});
export type LoginDto = z.infer<typeof LoginSchema>;
