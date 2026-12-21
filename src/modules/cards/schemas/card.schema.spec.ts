import { Error as MongooseError, Mongoose, Types } from 'mongoose';
import { CARD_CHECKLIST_MAX } from '../cards.constants.js';
import { CardPriority } from '../enums/card-priority.enum.js';
import { ChecklistItemStatus } from '../enums/checklist-item-status.enum.js';
import { Card, CardSchema } from './card.schema.js';

const mongoose = new Mongoose();
const CardModel = mongoose.model(Card.name, CardSchema);

/** Lỗi validate của document, `undefined` nếu hợp lệ. */
const validate = (doc: { validate(): Promise<void> }) =>
  doc.validate().then(
    () => undefined,
    (error: MongooseError.ValidationError) => error,
  );

const valid = () => ({
  board_id: new Types.ObjectId(),
  created_by: new Types.ObjectId(),
  title: 'Event loop',
  status: 'todo',
  position: 1024,
});

describe('CardSchema', () => {
  it('applies defaults for a minimal card', async () => {
    const card = new CardModel(valid());

    expect(await validate(card)).toBeUndefined();
    expect(card.priority).toBe(CardPriority.Normal);
    expect(card.confidence).toBeNull();
    expect(card.checklist).toHaveLength(0);
    expect(card.stats.checklist_total).toBe(0);
    expect(card.deleted_at).toBeNull();
  });

  it('gives checklist items their own _id and todo status', async () => {
    const card = new CardModel({
      ...valid(),
      checklist: [{ content: 'Microtask', position: 1 }],
    });

    expect(await validate(card)).toBeUndefined();
    expect(card.checklist[0]?._id).toBeInstanceOf(Types.ObjectId);
    expect(card.checklist[0]?.status).toBe(ChecklistItemStatus.Todo);
    expect(card.checklist[0]?.completed_at).toBeNull();
  });

  it.each([
    ['confidence out of range', { confidence: 6 }, 'confidence'],
    ['non-integer confidence', { confidence: 2.5 }, 'confidence'],
    ['unknown priority', { priority: 'urgent' }, 'priority'],
    ['empty title', { title: '' }, 'title'],
  ])('rejects %s', async (_label, patch, path) => {
    const card = new CardModel({ ...valid(), ...patch });
    expect((await validate(card))?.errors[path]).toBeDefined();
  });

  it(`rejects more than ${CARD_CHECKLIST_MAX} checklist items`, async () => {
    const checklist = Array.from(
      { length: CARD_CHECKLIST_MAX + 1 },
      (_, i) => ({ content: `item ${i}`, position: i }),
    );
    const card = new CardModel({ ...valid(), checklist });
    expect((await validate(card))?.errors.checklist).toBeDefined();
  });

  it('declares the board index in ESR order and a board-scoped text index', () => {
    const keys = CardSchema.indexes().map(([fields]) => fields);
    expect(keys).toContainEqual({
      board_id: 1,
      deleted_at: 1,
      status: 1,
      position: 1,
    });
    expect(keys).toContainEqual({
      board_id: 1,
      title: 'text',
      'checklist.content': 'text',
    });
  });
});
