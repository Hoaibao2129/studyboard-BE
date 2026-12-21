import { Types } from 'mongoose';
import type { LeanDoc } from '../../common/database/base.repository.js';
import {
  masteredPercent,
  toBoardResponse,
  toBoardSummary,
} from './boards.mapper.js';
import { BoardColor } from './enums/board-color.enum.js';
import { LabelColor } from './enums/label-color.enum.js';
import type { Board } from './schemas/board.schema.js';

const labelId = new Types.ObjectId();
const board = {
  _id: new Types.ObjectId(),
  name: 'System Design',
  description: '',
  color: BoardColor.Green,
  labels: [{ _id: labelId, name: 'Cache', color: LabelColor.Teal }],
  stats: { card_count: 33, checklist_total: 160, checklist_done: 19 },
  created_at: new Date('2026-12-21T07:00:00Z'),
  updated_at: new Date('2026-12-21T08:00:00Z'),
} as unknown as LeanDoc<Board>;

describe('boards mapper', () => {
  it('[AC-BRD-01] toBoardResponse uses the FE field names', () => {
    expect(toBoardResponse(board)).toEqual({
      _id: board._id.toString(),
      title: 'System Design',
      description: '',
      color: 'green',
      labels: [{ _id: labelId.toString(), name: 'Cache', color: 'teal' }],
      progress: { done: 19, total: 160 },
      createdAt: '2026-12-21T07:00:00.000Z',
      updatedAt: '2026-12-21T08:00:00.000Z',
    });
  });

  it('[AC-BRD-05] toBoardSummary reads the denormalized stats (19/160 → 12%)', () => {
    expect(toBoardSummary(board)).toEqual({
      _id: board._id.toString(),
      title: 'System Design',
      color: 'green',
      cardCount: 33,
      masteredPercent: 12,
    });
  });

  it('[AC-BRD-05] masteredPercent is 0 for a board without checklist items', () => {
    expect(masteredPercent(0, 0)).toBe(0);
    expect(masteredPercent(1, 3)).toBe(33);
    expect(masteredPercent(2, 3)).toBe(67);
  });
});
