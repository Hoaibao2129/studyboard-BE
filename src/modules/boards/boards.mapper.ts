import type { LeanDoc } from '../../common/database/base.repository.js';
import type { BoardColor } from './enums/board-color.enum.js';
import type { LabelColor } from './enums/label-color.enum.js';
import type { Board } from './schemas/board.schema.js';

export interface BoardLabelResponse {
  _id: string;
  name: string;
  color: LabelColor;
}

export interface BoardResponse {
  _id: string;
  title: string;
  description: string;
  color: BoardColor;
  labels: BoardLabelResponse[];
  /** Mục checklist đã tick / tổng của cả board. */
  progress: { done: number; total: number };
  createdAt: string;
  updatedAt: string;
}

export interface BoardSummaryResponse {
  _id: string;
  title: string;
  color: BoardColor;
  cardCount: number;
  /** 0–100 */
  masteredPercent: number;
}

/** % đã nắm, làm tròn; board không có mục nào → 0 (BR-04). */
export function masteredPercent(done: number, total: number): number {
  return total === 0 ? 0 : Math.round((done / total) * 100);
}

export function toBoardResponse(board: LeanDoc<Board>): BoardResponse {
  return {
    _id: board._id.toString(),
    title: board.name,
    description: board.description,
    color: board.color,
    labels: board.labels.map((label) => ({
      _id: label._id.toString(),
      name: label.name,
      color: label.color,
    })),
    progress: {
      done: board.stats.checklist_done,
      total: board.stats.checklist_total,
    },
    createdAt: board.created_at.toISOString(),
    updatedAt: board.updated_at.toISOString(),
  };
}

export function toBoardSummary(board: LeanDoc<Board>): BoardSummaryResponse {
  return {
    _id: board._id.toString(),
    title: board.name,
    color: board.color,
    cardCount: board.stats.card_count,
    masteredPercent: masteredPercent(
      board.stats.checklist_done,
      board.stats.checklist_total,
    ),
  };
}
