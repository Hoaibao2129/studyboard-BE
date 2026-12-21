import { z } from 'zod';
import {
  CARD_CHECKLIST_MAX,
  CARD_TITLE_MAX_LENGTH,
  CHECKLIST_CONTENT_MAX_LENGTH,
} from '../../cards/cards.constants.js';
import { CardPriority } from '../../cards/enums/card-priority.enum.js';
import {
  BOARD_DESCRIPTION_MAX_LENGTH,
  BOARD_LABEL_NAME_MAX_LENGTH,
  BOARD_TITLE_MAX_LENGTH,
} from '../boards.constants.js';
import { BoardColor } from '../enums/board-color.enum.js';
import { LabelColor } from '../enums/label-color.enum.js';

const Key = z.string().regex(/^[a-z0-9_-]{1,32}$/);

const RoadmapCardSchema = z.object({
  ref: z.string().min(1),
  label: Key,
  title: z.string().trim().min(1).max(CARD_TITLE_MAX_LENGTH),
  priority: z.enum(CardPriority),
  status: Key,
  checklist: z
    .array(z.string().trim().min(1).max(CHECKLIST_CONTENT_MAX_LENGTH))
    .max(CARD_CHECKLIST_MAX),
});

/** File lộ trình ôn tập mẫu (vd. templates/backend-roadmap.json). */
export const RoadmapTemplateSchema = z
  .object({
    board: z.object({
      name: z.string().trim().min(1).max(BOARD_TITLE_MAX_LENGTH),
      description: z.string().max(BOARD_DESCRIPTION_MAX_LENGTH).default(''),
      color: z.enum(BoardColor).default(BoardColor.Blue),
      template: Key,
      columns: z
        .array(
          z.object({
            key: Key,
            name: z.string().trim().min(1).max(50),
            is_done: z.boolean().default(false),
          }),
        )
        .min(1),
      labels: z.array(
        z.object({
          key: Key,
          name: z.string().trim().min(1).max(BOARD_LABEL_NAME_MAX_LENGTH),
          color: z.enum(LabelColor),
        }),
      ),
    }),
    cards: z.array(RoadmapCardSchema),
  })
  .superRefine(({ board, cards }, ctx) => {
    const issue = (path: (string | number)[], message: string) =>
      ctx.addIssue({ code: 'custom', path, message });
    const duplicates = (keys: string[]) =>
      keys.filter((key, i) => keys.indexOf(key) !== i);

    for (const key of duplicates(board.columns.map((c) => c.key)))
      issue(['board', 'columns'], `Duplicate column key "${key}"`);
    for (const key of duplicates(board.labels.map((l) => l.key)))
      issue(['board', 'labels'], `Duplicate label key "${key}"`);
    for (const ref of duplicates(cards.map((c) => c.ref)))
      issue(['cards'], `Duplicate card ref "${ref}"`);

    const columnKeys = new Set(board.columns.map((c) => c.key));
    const labelKeys = new Set(board.labels.map((l) => l.key));
    cards.forEach((card, i) => {
      if (!columnKeys.has(card.status))
        issue(['cards', i, 'status'], `Unknown column "${card.status}"`);
      if (!labelKeys.has(card.label))
        issue(['cards', i, 'label'], `Unknown label "${card.label}"`);
    });
  });

export type RoadmapTemplate = z.infer<typeof RoadmapTemplateSchema>;
export type RoadmapTemplateCard = RoadmapTemplate['cards'][number];

/** Parse + validate, lỗi thì liệt kê từng field. */
export function parseRoadmapTemplate(
  raw: unknown,
  source: string,
): RoadmapTemplate {
  const result = RoadmapTemplateSchema.safeParse(raw);
  if (!result.success) {
    const issues = result.error.issues
      .map((i) => `  - ${i.path.join('.')}: ${i.message}`)
      .join('\n');
    throw new Error(`Invalid roadmap template ${source}:\n${issues}`);
  }
  return result.data;
}
