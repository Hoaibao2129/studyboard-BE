import { Types } from 'mongoose';
import type { EntityId } from '../../common/database/base.repository.js';
import { CARD_POSITION_GAP } from './cards.constants.js';
import { CardPriority } from './enums/card-priority.enum.js';
import { ChecklistItemStatus } from './enums/checklist-item-status.enum.js';
import type { Card } from './schemas/card.schema.js';

export interface NewCardInput {
  title: string;
  priority: CardPriority;
  /** Key cột của board. */
  status: string;
  checklist: string[];
  label_ids?: Types.ObjectId[];
  /** Set khi thẻ nằm sẵn ở cột `is_done`. */
  completed?: boolean;
}

export type NewCardDoc = Omit<Card, 'created_at' | 'updated_at'>;

/**
 * Dựng document thẻ mới (chưa ghi DB) theo thứ tự truyền vào:
 * position 1024, 2048… trong từng cột; checklist todo, đánh số 1..n; stats tính sẵn.
 */
export function buildNewCards(
  boardId: EntityId,
  createdBy: EntityId,
  items: NewCardInput[],
  now: Date = new Date(),
): NewCardDoc[] {
  const boardObjectId = new Types.ObjectId(boardId);
  const creatorObjectId = new Types.ObjectId(createdBy);
  const nextPosition = new Map<string, number>();

  return items.map((item) => {
    const position = (nextPosition.get(item.status) ?? 0) + CARD_POSITION_GAP;
    nextPosition.set(item.status, position);
    const checklist = item.checklist.map((content, i) => ({
      _id: new Types.ObjectId(),
      content,
      status: ChecklistItemStatus.Todo,
      position: i + 1,
      completed_at: null,
      created_at: now,
    }));

    return {
      board_id: boardObjectId,
      created_by: creatorObjectId,
      title: item.title,
      description: null,
      status: item.status,
      position,
      label_ids: item.label_ids ?? [],
      priority: item.priority,
      confidence: null,
      due_date: null,
      checklist,
      notes: [],
      stats: { checklist_total: checklist.length, checklist_done: 0 },
      status_changed_at: now,
      completed_at: item.completed ? now : null,
      deleted_at: null,
    };
  });
}
