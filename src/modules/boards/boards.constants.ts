import { DefaultColumnKey } from './enums/default-column-key.enum.js';

export const BOARD_TITLE_MAX_LENGTH = 100;
export const BOARD_DESCRIPTION_MAX_LENGTH = 300;
export const BOARD_LABEL_MAX = 10;
export const BOARD_LABEL_NAME_MAX_LENGTH = 30;

/** 4 cột cố định của board mới, theo thứ tự hiển thị (BR-02). */
export const DEFAULT_BOARD_COLUMNS = [
  { key: DefaultColumnKey.Todo, name: 'Cần ôn', position: 1, is_done: false },
  {
    key: DefaultColumnKey.Learning,
    name: 'Đang ôn',
    position: 2,
    is_done: false,
  },
  {
    key: DefaultColumnKey.Review,
    name: 'Cần ôn lại',
    position: 3,
    is_done: false,
  },
  {
    key: DefaultColumnKey.Mastered,
    name: 'Đã nắm chắc',
    position: 4,
    is_done: true,
  },
] as const;
