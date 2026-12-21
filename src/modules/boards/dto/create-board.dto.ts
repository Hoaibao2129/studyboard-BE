import { z } from 'zod';
import {
  BOARD_DESCRIPTION_MAX_LENGTH,
  BOARD_LABEL_MAX,
  BOARD_LABEL_NAME_MAX_LENGTH,
  BOARD_TITLE_MAX_LENGTH,
} from '../boards.constants.js';
import { BoardColor } from '../enums/board-color.enum.js';
import { BoardTemplate } from '../enums/board-template.enum.js';
import { LabelColor } from '../enums/label-color.enum.js';

export const CreateBoardSchema = z.object({
  title: z.string().trim().min(1).max(BOARD_TITLE_MAX_LENGTH),
  description: z.string().trim().max(BOARD_DESCRIPTION_MAX_LENGTH).default(''),
  color: z.enum(BoardColor).default(BoardColor.Blue),
  labels: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(BOARD_LABEL_NAME_MAX_LENGTH),
        color: z.enum(LabelColor),
      }),
    )
    .max(BOARD_LABEL_MAX)
    .default([]),
  template: z.enum(BoardTemplate).default(BoardTemplate.Empty),
});
export type CreateBoardDto = z.infer<typeof CreateBoardSchema>;
