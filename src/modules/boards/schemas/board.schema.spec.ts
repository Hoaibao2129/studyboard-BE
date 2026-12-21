import { Error as MongooseError, Mongoose, Types } from 'mongoose';
import { Board, BoardSchema } from './board.schema.js';

const mongoose = new Mongoose();
const BoardModel = mongoose.model(Board.name, BoardSchema);

/** Lỗi validate của document, `undefined` nếu hợp lệ. */
const validate = (doc: { validate(): Promise<void> }) =>
  doc.validate().then(
    () => undefined,
    (error: MongooseError.ValidationError) => error,
  );

const column = (key: string, position: number, is_done = false) => ({
  key,
  name: key,
  position,
  is_done,
});

describe('BoardSchema', () => {
  it('[AC-BRD-01] accepts a board with unique column keys, default color and zeroed stats', async () => {
    const board = new BoardModel({
      owner_id: new Types.ObjectId(),
      name: 'Ôn tập Backend',
      columns: [column('todo', 1), column('done', 2, true)],
      labels: [{ name: 'MongoDB', color: 'blue' }],
    });

    expect(await validate(board)).toBeUndefined();
    expect(board.color).toBe('blue');
    expect(board.description).toBe('');
    expect(board.toObject().stats).toEqual({
      card_count: 0,
      checklist_total: 0,
      checklist_done: 0,
    });
    expect(board.labels[0]?._id).toBeInstanceOf(Types.ObjectId);
  });

  it('rejects duplicate column keys', async () => {
    const board = new BoardModel({
      owner_id: new Types.ObjectId(),
      name: 'x',
      columns: [column('todo', 1), column('todo', 2)],
    });

    expect((await validate(board))?.errors.columns).toBeDefined();
  });

  it.each([
    ['board color outside BoardColor', { color: '#1f5fa8' }, 'color'],
    [
      'label color outside LabelColor',
      { labels: [{ name: 'JS', color: '#ff0000' }] },
      'labels.0.color',
    ],
    [
      'label name over 30 characters',
      { labels: [{ name: 'x'.repeat(31), color: 'red' }] },
      'labels.0.name',
    ],
    [
      'description over 300 characters',
      { description: 'x'.repeat(301) },
      'description',
    ],
  ])('[AC-BRD-02] rejects %s', async (_label, patch, path) => {
    const board = new BoardModel({
      owner_id: new Types.ObjectId(),
      name: 'x',
      ...patch,
    });
    expect((await validate(board))?.errors[path]).toBeDefined();
  });
});
