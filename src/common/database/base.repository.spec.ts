import { jest } from '@jest/globals';
import type { Model } from 'mongoose';
import { BaseRepository } from './base.repository.js';
import {
  SoftDeleteRepository,
  type SoftDeletable,
} from './soft-delete.repository.js';

interface Item extends SoftDeletable {
  name: string;
}

/** Query giả: mọi method chain trả lại chính nó, `exec()` trả `result`. */
function fakeQuery(result: unknown) {
  const query: Record<string, unknown> = {};
  for (const m of ['lean', 'sort', 'skip', 'limit', 'select', 'session']) {
    query[m] = jest.fn(() => query);
  }
  query.exec = jest.fn(async () => result);
  return query;
}

function fakeModel(results: Record<string, unknown> = {}) {
  const model: Record<string, jest.Mock> = {};
  for (const m of [
    'findOne',
    'find',
    'countDocuments',
    'exists',
    'findOneAndUpdate',
    'updateOne',
    'updateMany',
    'deleteOne',
    'deleteMany',
  ]) {
    model[m] = jest.fn(() => fakeQuery(results[m] ?? null));
  }
  return model;
}

class PlainRepo extends BaseRepository<Item> {
  constructor(model: unknown) {
    super(model as Model<Item>);
  }
  countByName(name: string) {
    return this.count({ name });
  }
}

class SoftRepo extends SoftDeleteRepository<Item> {
  constructor(model: unknown) {
    super(model as Model<Item>);
  }
  existsByName(name: string) {
    return this.exists({ name });
  }
}

const ID = '64b7f0c2a1b2c3d4e5f60718';

describe('BaseRepository', () => {
  it('findById queries by _id without extra scope', async () => {
    const model = fakeModel({ findOne: { _id: ID, name: 'a' } });
    const repo = new PlainRepo(model);

    await expect(repo.findById(ID)).resolves.toEqual({ _id: ID, name: 'a' });
    expect(model.findOne).toHaveBeenCalledWith(
      { _id: ID },
      undefined,
      undefined,
    );
  });

  it('updateById returns the new document and runs validators', async () => {
    const model = fakeModel({ findOneAndUpdate: { _id: ID, name: 'b' } });
    const repo = new PlainRepo(model);

    await repo.updateById(ID, { $set: { name: 'b' } });

    expect(model.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: ID },
      { $set: { name: 'b' } },
      { returnDocument: 'after', runValidators: true, session: undefined },
    );
  });

  it('deleteById returns false when nothing was deleted', async () => {
    const repo = new PlainRepo(fakeModel({ deleteOne: { deletedCount: 0 } }));
    await expect(repo.deleteById(ID)).resolves.toBe(false);
  });

  it('paginate computes skip / totalPages and runs find + count together', async () => {
    const model = fakeModel({ find: [{ name: 'x' }], countDocuments: 41 });
    const repo = new PlainRepo(model);

    const result = await repo.paginate({ name: 'x' }, { page: 3, limit: 20 });

    expect(result).toEqual({
      items: [{ name: 'x' }],
      total: 41,
      page: 3,
      limit: 20,
      totalPages: 3,
    });
    const query = model.find.mock.results[0]?.value as Record<
      string,
      jest.Mock
    >;
    expect(query.skip).toHaveBeenCalledWith(40);
    expect(query.limit).toHaveBeenCalledWith(20);
    expect(query.sort).toHaveBeenCalledWith({ _id: -1 });
  });

  it('count passes the filter through unchanged', async () => {
    const model = fakeModel({ countDocuments: 2 });
    await expect(new PlainRepo(model).countByName('a')).resolves.toBe(2);
    expect(model.countDocuments).toHaveBeenCalledWith({ name: 'a' });
  });
});

describe('SoftDeleteRepository', () => {
  it('adds deleted_at: null to every scoped query', async () => {
    const model = fakeModel({ findOne: null, exists: null });
    const repo = new SoftRepo(model);

    await expect(repo.findById(ID)).resolves.toBeNull();
    await expect(repo.existsByName('a')).resolves.toBe(false);

    expect(model.findOne).toHaveBeenCalledWith(
      { _id: ID, deleted_at: null },
      undefined,
      undefined,
    );
    expect(model.exists).toHaveBeenCalledWith({ name: 'a', deleted_at: null });
  });

  it('softDeleteById only touches records that are not deleted yet', async () => {
    const model = fakeModel({ updateOne: { modifiedCount: 1 } });
    const repo = new SoftRepo(model);

    await expect(repo.softDeleteById(ID)).resolves.toBe(true);

    const [filter, update] = model.updateOne.mock.calls[0] as [
      unknown,
      { $set: { deleted_at: unknown } },
    ];
    expect(filter).toEqual({ _id: ID, deleted_at: null });
    expect(update.$set.deleted_at).toBeInstanceOf(Date);
  });

  it('restoreById targets deleted records only', async () => {
    const model = fakeModel({ updateOne: { modifiedCount: 0 } });
    const repo = new SoftRepo(model);

    await expect(repo.restoreById(ID)).resolves.toBe(false);
    expect(model.updateOne).toHaveBeenCalledWith(
      { _id: ID, deleted_at: { $ne: null } },
      { $set: { deleted_at: null } },
      { session: undefined },
    );
  });
});
