import { CardPriority } from '../../cards/enums/card-priority.enum.js';
import { DefaultColumnKey } from '../enums/default-column-key.enum.js';
import { DEFAULT_BOARD_COLUMNS } from '../boards.constants.js';
import { loadBackendRoadmap } from './backend-roadmap.template.js';
import { RoadmapTemplateSchema } from './roadmap-template.schema.js';

describe('backend roadmap template', () => {
  it('[AC-BRD-03] has 33 cards, all in the todo column, with checklists', async () => {
    const roadmap = await loadBackendRoadmap();

    expect(roadmap.cards).toHaveLength(33);
    expect(roadmap.cards.every((c) => c.status === DefaultColumnKey.Todo)).toBe(
      true,
    );
    expect(roadmap.cards[0]).toMatchObject({
      title: 'Event loop & bất đồng bộ',
      priority: CardPriority.High,
    });
    expect(roadmap.cards[0]!.checklist).toHaveLength(5);
  });

  it('uses the same column keys as a new board', async () => {
    const roadmap = await loadBackendRoadmap();
    expect(roadmap.board.columns.map((c) => c.key)).toEqual(
      DEFAULT_BOARD_COLUMNS.map((c) => c.key),
    );
  });

  it('is cached between calls', async () => {
    expect(await loadBackendRoadmap()).toBe(await loadBackendRoadmap());
  });

  it('rejects a card pointing to an unknown label or column', async () => {
    const raw = structuredClone(await loadBackendRoadmap());
    raw.cards[0] = { ...raw.cards[0]!, label: 'nope', status: 'later' };

    const result = RoadmapTemplateSchema.safeParse(raw);

    expect(result.error?.issues.map((i) => i.path.join('.'))).toEqual([
      'cards.0.status',
      'cards.0.label',
    ]);
  });

  it('rejects hex colors (colors are enum keys)', async () => {
    const raw = structuredClone(await loadBackendRoadmap()) as unknown as {
      board: { color: string };
    };
    raw.board.color = '#1f5fa8';
    expect(RoadmapTemplateSchema.safeParse(raw).success).toBe(false);
  });
});
