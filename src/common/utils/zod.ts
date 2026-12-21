import { z } from 'zod';

export const ObjectIdSchema = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');

export const EmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email().max(254));

export interface FieldErrorDetail {
  field: string;
  message: string;
}

/** Issue theo chuẩn Standard Schema (Zod và pipe của Nest đều dùng). */
interface SchemaIssue {
  readonly message: string;
  readonly path?: ReadonlyArray<PropertyKey | { readonly key: PropertyKey }>;
}

/** Issue → `[{ field: 'labels.0.name', message }]` (format `details` của VALIDATION_FAILED). */
export function issuesToFieldErrors(
  issues: readonly SchemaIssue[],
): FieldErrorDetail[] {
  return issues.map((issue) => ({
    field: (issue.path ?? [])
      .map((segment) =>
        String(typeof segment === 'object' ? segment.key : segment),
      )
      .join('.'),
    message: issue.message,
  }));
}
