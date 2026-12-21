import { jest } from '@jest/globals';
import { Types } from 'mongoose';
import type { LeanDoc } from '../../common/database/base.repository.js';
import type { CardsService } from '../cards/cards.service.js';
import { CardPriority } from '../cards/enums/card-priority.enum.js';
import { DEFAULT_BOARD_COLUMNS } from './boards.constants.js';
import type { BoardsRepository } from './boards.repository.js';
import { BoardsService } from './boards.service.js';
import type { CreateBoardDto } from './dto/create-board.dto.js';
import { BoardColor } from './enums/board-color.enum.js';
import { BoardMemberRole } from './enums/board-member-role.enum.js';
import { BoardTemplate } from './enums/board-template.enum.js';
import { LabelColor } from './enums/label-color.enum.js';
import type { Board } from './schemas/board.schema.js';
import { loadBackendRoadmap } from './templates/backend-roadmap.template.js';

const userId = new Types.ObjectId().toString();

function setup() {
  const repo = {
    create: jest.fn<BoardsRepository['create']>(),
    deleteById: jest.fn<BoardsRepository['deleteById']>(),
    findByMember: jest.fn<BoardsRepository['findByMember']>(),
  };
  // Giả lập DB: trả lại đúng document được ghi, thêm _id + timestamps.
  repo.create.mockImplementation(
    async (data) =>
      ({
        _id: new Types.ObjectId(),
        created_at: new Date(),
        updated_at: new Date(),
        ...data,
      }) as LeanDoc<Board>,
  );
  const cards = {
    createManyForBoard: jest.fn<CardsService['createManyForBoard']>(),
  };
  const service = new BoardsService(
    repo as unknown as BoardsRepository,
    cards as unknown as CardsService,
  );
  return { repo, cards, service };
}

const dto = (patch: Partial<CreateBoardDto> = {}): CreateBoardDto => ({
  title: 'System Design',
  description: '',
  color: BoardColor.Green,
  labels: [{ name: 'Cache', color: LabelColor.Teal }],
  template: BoardTemplate.Empty,
  ...patch,
});

describe('BoardsService.create', () => {
  it('[AC-BRD-01] creates an empty board with 4 default columns and the user as sole owner', async () => {
    const { repo, cards, service } = setup();

    const result = await service.create(userId, dto());

    const saved = repo.create.mock.calls[0]![0];
    expect(saved.name).toBe('System Design');
    expect(saved.owner_id?.toString()).toBe(userId);
    expect(saved.columns).toEqual(DEFAULT_BOARD_COLUMNS.map((c) => ({ ...c })));
    expect(saved.members).toEqual([
      {
        user_id: new Types.ObjectId(userId),
        role: BoardMemberRole.Owner,
        joined_at: expect.any(Date),
      },
    ]);
    expect(saved.labels).toEqual([
      { _id: expect.any(Types.ObjectId), name: 'Cache', color: 'teal' },
    ]);
    expect(saved.stats).toEqual({
      card_count: 0,
      checklist_total: 0,
      checklist_done: 0,
    });
    expect(saved.template).toBeNull();
    expect(cards.createManyForBoard).not.toHaveBeenCalled();

    expect(result).toMatchObject({
      title: 'System Design',
      description: '',
      color: 'green',
      labels: [{ name: 'Cache', color: 'teal' }],
      progress: { done: 0, total: 0 },
    });
    expect(typeof result._id).toBe('string');
  });

  it('[AC-BRD-03] backend_roadmap template copies 33 unlabeled cards into todo and precomputes stats', async () => {
    const { repo, cards, service } = setup();
    cards.createManyForBoard.mockResolvedValue(33);
    const roadmap = await loadBackendRoadmap();
    const totalItems = roadmap.cards.reduce(
      (sum, c) => sum + c.checklist.length,
      0,
    );

    const result = await service.create(
      userId,
      dto({ template: BoardTemplate.BackendRoadmap }),
    );

    const saved = repo.create.mock.calls[0]![0];
    expect(saved.template).toBe(BoardTemplate.BackendRoadmap);
    expect(saved.stats).toEqual({
      card_count: 33,
      checklist_total: totalItems,
      checklist_done: 0,
    });

    const [boardId, createdBy, items] = cards.createManyForBoard.mock.calls[0]!;
    expect(boardId.toString()).toBe(result._id);
    expect(createdBy).toBe(userId);
    expect(items).toHaveLength(33);
    expect(items[0]).toEqual({
      title: 'Event loop & bất đồng bộ',
      priority: CardPriority.High,
      status: 'todo',
      checklist: roadmap.cards[0]!.checklist,
      completed: false,
    });
    expect(items.every((item) => item.label_ids === undefined)).toBe(true);
    expect(result.progress).toEqual({ done: 0, total: totalItems });
  });

  it('[AC-BRD-03] removes the new board when creating its cards fails', async () => {
    const { repo, cards, service } = setup();
    const failure = new Error('insertMany failed');
    cards.createManyForBoard.mockRejectedValue(failure);
    repo.deleteById.mockResolvedValue(true);

    await expect(
      service.create(userId, dto({ template: BoardTemplate.BackendRoadmap })),
    ).rejects.toBe(failure);

    const created = (await repo.create.mock.results[0]!
      .value) as LeanDoc<Board>;
    expect(repo.deleteById).toHaveBeenCalledWith(created._id);
  });
});

describe('BoardsService.list', () => {
  const doc = (name: string, done: number, total: number) =>
    ({
      _id: new Types.ObjectId(),
      name,
      color: BoardColor.Blue,
      stats: { card_count: 2, checklist_total: total, checklist_done: done },
    }) as unknown as LeanDoc<Board>;

  it('[AC-BRD-05] returns summaries in repository order', async () => {
    const { repo, service } = setup();
    repo.findByMember.mockResolvedValue([
      doc('Backend', 19, 160),
      doc('System Design', 0, 0),
    ]);

    const result = await service.list(userId, { q: undefined });

    expect(repo.findByMember).toHaveBeenCalledWith(userId, undefined);
    expect(result.map((b) => [b.title, b.masteredPercent])).toEqual([
      ['Backend', 12],
      ['System Design', 0],
    ]);
  });

  it('[AC-BRD-06] user without boards → []', async () => {
    const { repo, service } = setup();
    repo.findByMember.mockResolvedValue([]);
    await expect(service.list(userId, { q: undefined })).resolves.toEqual([]);
  });

  it('[AC-BRD-07] passes the search keyword to the repository', async () => {
    const { repo, service } = setup();
    repo.findByMember.mockResolvedValue([]);

    await service.list(userId, { q: 'SYSTEM' });

    expect(repo.findByMember).toHaveBeenCalledWith(userId, 'SYSTEM');
  });
});
