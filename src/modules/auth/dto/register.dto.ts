import { z } from 'zod';
import { EmailSchema } from '../../../common/utils/zod.js';

export const PASSWORD_MIN_LENGTH = 8;
/** scrypt không giới hạn, nhưng giữ 72 như bcrypt để chặn payload quá dài. */
export const PASSWORD_MAX_LENGTH = 72;

export const RegisterSchema = z.object({
  email: EmailSchema,
  password: z.string().min(PASSWORD_MIN_LENGTH).max(PASSWORD_MAX_LENGTH),
  name: z.string().trim().min(1).max(100),
});
export type RegisterDto = z.infer<typeof RegisterSchema>;
