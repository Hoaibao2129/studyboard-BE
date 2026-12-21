import { z } from 'zod';
import { BOARD_TITLE_MAX_LENGTH } from '../boards.constants.js';

export const ListBoardsQuerySchema = z.object({
  /** Tìm theo tên; chuỗi rỗng = không lọc. */
  q: z
    .string()
    .trim()
    .max(BOARD_TITLE_MAX_LENGTH)
    .optional()
    .transform((value) => value || undefined),
});
export type ListBoardsQueryDto = z.infer<typeof ListBoardsQuerySchema>;
