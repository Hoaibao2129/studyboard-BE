import type { SchemaOptions } from 'mongoose';

/** Field dùng snake_case (docs thiết kế schema) → đổi tên field timestamps cho khớp. */
export const BASE_SCHEMA_OPTIONS = {
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
  versionKey: false,
} satisfies SchemaOptions;

/** Collection chỉ ghi thêm / không có updated_at (sessions, activities). */
export const CREATED_ONLY_SCHEMA_OPTIONS = {
  timestamps: { createdAt: 'created_at', updatedAt: false },
  versionKey: false,
} satisfies SchemaOptions;

/** Sub-document embed không cần `_id` riêng. */
export const EMBEDDED_NO_ID_OPTIONS = {
  _id: false,
  versionKey: false,
} satisfies SchemaOptions;
