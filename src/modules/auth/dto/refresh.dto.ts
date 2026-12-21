import { z } from 'zod';

export const RefreshSchema = z.object({
  refreshToken: z.string().min(1).max(200),
});
export type RefreshDto = z.infer<typeof RefreshSchema>;
