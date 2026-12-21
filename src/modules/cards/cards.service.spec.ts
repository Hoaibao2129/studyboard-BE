import { jest } from '@jest/globals';
import { Types } from 'mongoose';
import type { LeanDoc } from '../../common/database/base.repository.js';
import { buildNewCards } from './card-builder.js';
import { CARD_POSITION_GAP } from './cards.constants.js';
import type { CardsRepository } from './cards.repository.js';
import { CardsService } from './cards.service.js';
import { CardPriority } from './enums/card-priority.enum.js';
import type { Card } from './schemas/card.schema.js';

const boardId = new Types.ObjectId();
const userId = new Types.ObjectId();

describe('buildNewCards', () => {
  it('[AC-BRD-03] numbers positions per column and checklist items, precomputes stats', () => {
    const now = new Date('2026-12-21T07:00:00Z');
    const cards = buildNewCards(
      boardId.toString(),
      userId.toString(),
      [
        {
          title: 'A',
          priority: CardPriority.High,
          status: 'todo',
          checklist: ['x', 'y'],
        },
        {
          title: 'B',
          priority: CardPriority.Normal,
          status: 'todo',
          checklist: [],
        },
        {
          title: 'C',
          priority: CardPriority.Normal,
          status: 'mastered',
          checklist: ['z'],
          completed: true,
        },
      ],
      now,
    );

    expect(cards.map((c) => [c.status, c.position])).toEqual([
      ['todo', CARD_POSITION_GAP],
      ['todo', CARD_POSITION_GAP * 2],
      ['mastered', CARD_POSITION_GAP],
    ]);
    expect(cards[0]!.board_id.equals(boardId)).toBe(true);
    expect(cards[0]!.created_by.equals(userId)).toBe(true);
    expect(
      cards[0]!.checklist.map((i) => [i.content, i.status, i.position]),
    ).toEqual([
      ['x', 'todo', 1],
      ['y', 'todo', 2],
    ]);
    expect(cards[0]!.stats).toEqual({ checklist_total: 2, checklist_done: 0 });
    expect(cards[0]!.label_ids).toEqual([]);
    expect(cards[0]!.completed_at).toBeNull();
    expect(cards[2]!.completed_at).toEqual(now);
  });
});

describe('CardsService.createManyForBoard', () => {
  it('[AC-BRD-03] inserts the built cards and returns how many were created', async () => {
    const createMany = jest.fn<CardsRepository['createMany']>();
    createMany.mockImplementation(async (docs) => docs as LeanDoc<Card>[]);
    const service = new CardsService({
      createMany,
    } as unknown as CardsRepository);

    const count = await service.createManyForBoard(boardId, userId, [
      {
        title: 'A',
        priority: CardPriority.High,
        status: 'todo',
        checklist: ['x'],
      },
    ]);

    expect(count).toBe(1);
    expect(createMany.mock.calls[0]![0]).toHaveLength(1);
  });

  it('does not touch the DB for an empty list', async () => {
    const createMany = jest.fn<CardsRepository['createMany']>();
    const service = new CardsService({
      createMany,
    } as unknown as CardsRepository);

    await expect(service.createManyForBoard(boardId, userId, [])).resolves.toBe(
      0,
    );
    expect(createMany).not.toHaveBeenCalled();
  });
});
