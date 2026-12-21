import { Types } from 'mongoose';
import { BoardMemberRole } from '../../modules/boards/enums/board-member-role.enum.js';
import type { Board } from '../../modules/boards/schemas/board.schema.js';
import {
  buildNewCards,
  type NewCardDoc,
} from '../../modules/cards/card-builder.js';
import type { RoadmapTemplate } from '../../modules/boards/templates/roadmap-template.schema.js';

export { CARD_POSITION_GAP } from '../../modules/cards/cards.constants.js';

type BoardInsert = Omit<Board, 'created_at' | 'updated_at'> & {
  _id: Types.ObjectId;
};

/**
 * Chuyển file seed thành document board + cards, chưa ghi DB.
 * - `label` (key trong file) → `_id` nhãn sinh mới; `ref` chỉ dùng trong file, không lưu.
 * - Cột: position 1..n theo thứ tự trong file. Thẻ: position 1024, 2048… trong từng cột.
 * - Thẻ ở cột `is_done` có `completed_at = now`. Stats tính sẵn.
 */
export function buildRoadmapDocs(
  seed: RoadmapTemplate,
  ownerId: Types.ObjectId,
  now: Date = new Date(),
): { board: BoardInsert; cards: NewCardDoc[] } {
  const boardId = new Types.ObjectId();
  const labels = seed.board.labels.map(({ key, name, color }) => ({
    key,
    _id: new Types.ObjectId(),
    name,
    color,
  }));
  const labelIdByKey = new Map(labels.map((l) => [l.key, l._id]));
  const doneColumns = new Set(
    seed.board.columns.filter((c) => c.is_done).map((c) => c.key),
  );
  const cards = buildNewCards(
    boardId,
    ownerId,
    seed.cards.map((card) => ({
      title: card.title,
      priority: card.priority,
      status: card.status,
      checklist: card.checklist,
      label_ids: [labelIdByKey.get(card.label)!],
      completed: doneColumns.has(card.status),
    })),
    now,
  );

  const board: BoardInsert = {
    _id: boardId,
    owner_id: ownerId,
    name: seed.board.name,
    description: seed.board.description,
    color: seed.board.color,
    columns: seed.board.columns.map((column, i) => ({
      ...column,
      position: i + 1,
    })),
    labels: labels.map(({ _id, name, color }) => ({ _id, name, color })),
    members: [
      { user_id: ownerId, role: BoardMemberRole.Owner, joined_at: now },
    ],
    stats: {
      card_count: cards.length,
      checklist_total: cards.reduce((sum, c) => sum + c.checklist.length, 0),
      checklist_done: 0,
    },
    template: seed.board.template,
    deleted_at: null,
  };

  return { board, cards };
}
