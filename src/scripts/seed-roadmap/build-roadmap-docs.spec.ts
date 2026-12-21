import { readFileSync } from 'node:fs';
import { Mongoose, Types } from 'mongoose';
import {
  Board,
  BoardSchema,
} from '../../modules/boards/schemas/board.schema.js';
import { Card, CardSchema } from '../../modules/cards/schemas/card.schema.js';
import { buildRoadmapDocs, CARD_POSITION_GAP } from './build-roadmap-docs.js';
import { BACKEND_ROADMAP_FILE } from '../../modules/boards/templates/backend-roadmap.template.js';
import {
  type RoadmapTemplate as RoadmapSeed,
  RoadmapTemplateSchema as RoadmapSeedSchema,
} from '../../modules/boards/templates/roadmap-template.schema.js';

const mongoose = new Mongoose();
const BoardModel = mongoose.model(Board.name, BoardSchema);
const CardModel = mongoose.model(Card.name, CardSchema);

const rawSeed: unknown = JSON.parse(readFileSync(BACKEND_ROADMAP_FILE, 'utf8'));

const minimalSeed = (patch: Partial<RoadmapSeed> = {}): unknown => ({
  board: {
    name: 'B',
    template: 'tpl',
    columns: [
      { key: 'todo', name: 'Todo' },
      { key: 'done', name: 'Done', is_done: true },
    ],
    labels: [{ key: 'js', name: 'JS', color: 'gray' }],
  },
  cards: [
    {
      ref: 'a',
      label: 'js',
      title: 'A',
      priority: 'high',
      status: 'todo',
      checklist: ['x', 'y'],
    },
    {
      ref: 'b',
      label: 'js',
      title: 'B',
      priority: 'normal',
      status: 'todo',
      checklist: [],
    },
    {
      ref: 'c',
      label: 'js',
      title: 'C',
      priority: 'normal',
      status: 'done',
      checklist: ['z'],
    },
  ],
  ...patch,
});

describe('RoadmapSeedSchema', () => {
  it('accepts the backend roadmap template', () => {
    expect(RoadmapSeedSchema.safeParse(rawSeed).success).toBe(true);
  });

  it('rejects a card pointing to an unknown label or column', () => {
    const seed = minimalSeed() as RoadmapSeed;
    seed.cards[0] = { ...seed.cards[0]!, label: 'nope', status: 'later' };

    const result = RoadmapSeedSchema.safeParse(seed);

    expect(result.success).toBe(false);
    expect(result.error?.issues.map((i) => i.path.join('.'))).toEqual([
      'cards.0.status',
      'cards.0.label',
    ]);
  });

  it('rejects duplicate card refs', () => {
    const seed = minimalSeed() as RoadmapSeed;
    seed.cards[1] = { ...seed.cards[1]!, ref: 'a' };
    expect(RoadmapSeedSchema.safeParse(seed).success).toBe(false);
  });
});

describe('buildRoadmapDocs', () => {
  const ownerId = new Types.ObjectId();
  const now = new Date('2026-12-21T07:00:00Z');

  it('maps labels to ids, numbers positions per column and precomputes stats', () => {
    const seed = RoadmapSeedSchema.parse(minimalSeed());
    const { board, cards } = buildRoadmapDocs(seed, ownerId, now);

    expect(board.columns.map((c) => c.position)).toEqual([1, 2]);
    expect(board.members).toEqual([
      { user_id: ownerId, role: 'owner', joined_at: now },
    ]);
    expect(board.stats).toEqual({
      card_count: 3,
      checklist_total: 3,
      checklist_done: 0,
    });
    expect(cards.map((c) => [c.status, c.position])).toEqual([
      ['todo', CARD_POSITION_GAP],
      ['todo', CARD_POSITION_GAP * 2],
      ['done', CARD_POSITION_GAP],
    ]);
    expect(cards.every((c) => c.board_id.equals(board._id))).toBe(true);
    expect(cards[0]!.label_ids).toEqual([board.labels[0]!._id]);
    expect(cards[0]!.checklist.map((i) => i.position)).toEqual([1, 2]);
    expect(cards[0]!.completed_at).toBeNull();
    expect(cards[2]!.completed_at).toEqual(now);
  });

  it('produces documents that pass the Mongoose schemas for the real seed file', async () => {
    const { board, cards } = buildRoadmapDocs(
      RoadmapSeedSchema.parse(rawSeed),
      ownerId,
      now,
    );

    await expect(new BoardModel(board).validate()).resolves.toBeUndefined();
    await Promise.all(
      cards.map((card) =>
        expect(new CardModel(card).validate()).resolves.toBeUndefined(),
      ),
    );
    expect(board.stats.card_count).toBe(33);
    expect(board.stats.checklist_total).toBe(
      cards.reduce((sum, c) => sum + c.checklist.length, 0),
    );
  });
});
