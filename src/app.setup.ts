import {
  type INestApplication,
  StandardSchemaValidationPipe,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { z } from 'zod';
import type { Env } from './common/config/env.schema.js';
import { ErrorCode } from './common/enums/error-code.enum.js';
import { AppException } from './common/errors/app.exception.js';
import { issuesToFieldErrors } from './common/utils/zod.js';

/** Cấu hình dùng chung cho main.ts và test HTTP. */
export function configureApp(app: INestApplication): void {
  // Message lỗi validate mặc định của Zod bằng tiếng Việt.
  z.config(z.locales.vi());

  const config = app.get<ConfigService<Env, true>>(ConfigService);
  app.enableCors({ origin: config.get('CORS_ORIGIN', { infer: true }) });

  // Validate @Body({ schema }) / @Param / @Query bằng Zod; lỗi → VALIDATION_FAILED + [{ field, message }]
  app.useGlobalPipes(
    new StandardSchemaValidationPipe({
      exceptionFactory: (issues) =>
        new AppException(
          ErrorCode.VALIDATION_FAILED,
          issuesToFieldErrors(issues),
        ),
    }),
  );
}
