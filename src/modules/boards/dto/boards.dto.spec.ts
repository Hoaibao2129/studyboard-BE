import { issuesToFieldErrors } from '../../../common/utils/zod.js';
import { CreateBoardSchema } from './create-board.dto.js';
import { ListBoardsQuerySchema } from './list-boards-query.dto.js';

const fieldsOf = (input: unknown) =>
  issuesToFieldErrors(
    CreateBoardSchema.safeParse(input).error?.issues ?? [],
  ).map((d) => d.field);

describe('CreateBoardSchema', () => {
  it('[AC-BRD-01] trims and applies defaults', () => {
    expect(CreateBoardSchema.parse({ title: '  System Design ' })).toEqual({
      title: 'System Design',
      description: '',
      color: 'blue',
      labels: [],
      template: 'empty',
    });
  });

  it.each([
    ['empty title', { title: '   ' }, ['title']],
    ['title over 100', { title: 'x'.repeat(101) }, ['title']],
    [
      'description over 300',
      { title: 'A', description: 'x'.repeat(301) },
      ['description'],
    ],
    ['unknown color', { title: 'A', color: 'purple' }, ['color']],
    [
      'empty label name',
      { title: 'A', labels: [{ name: ' ', color: 'red' }] },
      ['labels.0.name'],
    ],
    [
      'label color outside enum',
      { title: 'A', labels: [{ name: 'JS', color: '#fff' }] },
      ['labels.0.color'],
    ],
    [
      'more than 10 labels',
      {
        title: 'A',
        labels: Array.from({ length: 11 }, () => ({ name: 'L', color: 'red' })),
      },
      ['labels'],
    ],
    ['unknown template', { title: 'A', template: 'frontend' }, ['template']],
  ])('[AC-BRD-02] rejects %s', (_label, input, fields) => {
    expect(fieldsOf(input)).toEqual(fields);
  });
});

describe('ListBoardsQuerySchema', () => {
  it('[AC-BRD-07] trims q and treats an empty q as no filter', () => {
    expect(ListBoardsQuerySchema.parse({ q: '  system ' })).toEqual({
      q: 'system',
    });
    expect(ListBoardsQuerySchema.parse({ q: '   ' })).toEqual({ q: undefined });
    expect(ListBoardsQuerySchema.parse({})).toEqual({ q: undefined });
  });
});
