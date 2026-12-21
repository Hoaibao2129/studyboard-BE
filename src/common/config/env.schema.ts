import { z } from 'zod';

const DURATION_UNIT_SECONDS = { s: 1, m: 60, h: 3600, d: 86_400 } as const;

/** "900" | "15m" | "1h" | "7d" → số giây. */
export const DurationSchema = z
  .string()
  .trim()
  .regex(/^\d+[smhd]?$/, 'Expected a duration like 900, 15m, 1h or 7d')
  .transform((value) => {
    const unit = value.at(-1) as string;
    if (unit in DURATION_UNIT_SECONDS) {
      const amount = Number(value.slice(0, -1));
      return (
        amount *
        DURATION_UNIT_SECONDS[unit as keyof typeof DURATION_UNIT_SECONDS]
      );
    }
    return Number(value);
  })
  .refine((seconds) => seconds > 0, 'Duration must be greater than 0');

export const EnvSchema = z.object({
  PORT: z.coerce.number().int().positive().default(3000),
  MONGODB_URI: z.string().trim().min(1),
  JWT_ACCESS_SECRET: z.string().min(32),
  /** Đã đổi sang số giây. */
  JWT_ACCESS_TTL: DurationSchema.default(15 * 60),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(30),
  CORS_ORIGIN: z.string().trim().min(1).default('http://localhost:5173'),
});

export type Env = z.infer<typeof EnvSchema>;

/** Dùng cho `ConfigModule.forRoot({ validate })` — sai env thì dừng app ngay lúc khởi động. */
export function validateEnv(config: Record<string, unknown>): Env {
  const result = EnvSchema.safeParse(config);
  if (!result.success) {
    throw new Error(
      `Invalid environment variables:\n${z.prettifyError(result.error)}`,
    );
  }
  return result.data;
}
