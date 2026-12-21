import { jest } from '@jest/globals';
import { type Model, Types } from 'mongoose';
import { BoardsRepository } from './boards.repository.js';
import type { Board } from './schemas/board.schema.js';

function setup() {
  const exec = jest.fn(async () => []);
  const lean = jest.fn(() => ({ exec }));
  const find = jest.fn(() => ({ lean }));
  return {
    find,
    repo: new BoardsRepository({ find } as unknown as Model<Board>),
  };
}

describe('BoardsRepository.findByMember', () => {
  const userId = new Types.ObjectId();

  it('[AC-BRD-05] filters by member, hides soft-deleted boards and sorts by updated_at desc', async () => {
    const { find, repo } = setup();

    await repo.findByMember(userId.toString());

    expect(find).toHaveBeenCalledWith(
      { 'members.user_id': userId, deleted_at: null },
      undefined,
      { sort: { updated_at: -1 } },
    );
  });

  it('[AC-BRD-07] matches the keyword case-insensitively and literally', async () => {
    const { find, repo } = setup();

    await repo.findByMember(userId, 'a.*b');

    const [filter] = find.mock.calls[0] as unknown as [Record<string, unknown>];
    expect(filter.name).toEqual({ $regex: 'a\\.\\*b', $options: 'i' });
  });
});
