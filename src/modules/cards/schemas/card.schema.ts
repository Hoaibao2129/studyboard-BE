import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import {
  Schema as MongooseSchema,
  type HydratedDocument,
  Types,
} from 'mongoose';
import {
  BASE_SCHEMA_OPTIONS,
  EMBEDDED_NO_ID_OPTIONS,
} from '../../../common/database/schema-options.js';
import { Board } from '../../boards/schemas/board.schema.js';
import { User } from '../../users/schemas/user.schema.js';
import {
  CARD_CHECKLIST_MAX,
  CARD_NOTES_MAX,
  CARD_TITLE_MAX_LENGTH,
  CHECKLIST_CONTENT_MAX_LENGTH,
  NOTE_CONTENT_MAX_LENGTH,
} from '../cards.constants.js';
import { CardPriority } from '../enums/card-priority.enum.js';
import { ChecklistItemStatus } from '../enums/checklist-item-status.enum.js';

const maxItems = (max: number) => ({
  validator: (items: unknown[]) => items.length <= max,
  message: `At most ${max} items`,
});

@Schema({ versionKey: false })
export class ChecklistItem {
  _id: Types.ObjectId;

  @Prop({
    required: true,
    trim: true,
    minlength: 1,
    maxlength: CHECKLIST_CONTENT_MAX_LENGTH,
  })
  content: string;

  @Prop({
    type: String,
    enum: ChecklistItemStatus,
    default: ChecklistItemStatus.Todo,
  })
  status: ChecklistItemStatus;

  @Prop({ required: true })
  position: number;

  /** Khác null ⇔ status = done. Service luôn set 2 field trong cùng 1 lệnh update. */
  @Prop({ type: Date, default: null })
  completed_at: Date | null;

  @Prop({ type: Date, default: Date.now })
  created_at: Date;
}
export const ChecklistItemSchema = SchemaFactory.createForClass(ChecklistItem);

@Schema({ versionKey: false })
export class CardNote {
  _id: Types.ObjectId;

  @Prop({
    required: true,
    trim: true,
    minlength: 1,
    maxlength: NOTE_CONTENT_MAX_LENGTH,
  })
  content: string;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: User.name, required: true })
  created_by: Types.ObjectId;

  @Prop({ type: Date, default: Date.now })
  created_at: Date;

  @Prop({ type: Date, default: Date.now })
  updated_at: Date;
}
export const CardNoteSchema = SchemaFactory.createForClass(CardNote);

@Schema(EMBEDDED_NO_ID_OPTIONS)
export class CardStats {
  @Prop({ default: 0, min: 0 })
  checklist_total: number;

  @Prop({ default: 0, min: 0 })
  checklist_done: number;
}
export const CardStatsSchema = SchemaFactory.createForClass(CardStats);

@Schema({ ...BASE_SCHEMA_OPTIONS, collection: 'cards' })
export class Card {
  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: Board.name,
    required: true,
  })
  board_id: Types.ObjectId;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: User.name, required: true })
  created_by: Types.ObjectId;

  @Prop({
    required: true,
    trim: true,
    minlength: 1,
    maxlength: CARD_TITLE_MAX_LENGTH,
  })
  title: string;

  @Prop({ type: String, default: null, maxlength: 5000 })
  description: string | null;

  /** = `boards.columns.key` — không phải enum vì mỗi board tự đặt cột. */
  @Prop({ required: true })
  status: string;

  /** Thứ tự trong cột: cách nhau 1024, chèn giữa = trung bình cộng. */
  @Prop({ required: true })
  position: number;

  /** = `boards.labels._id`. */
  @Prop({ type: [MongooseSchema.Types.ObjectId], default: [] })
  label_ids: Types.ObjectId[];

  @Prop({ type: String, enum: CardPriority, default: CardPriority.Normal })
  priority: CardPriority;

  /** Mức tự tin 1–5, null = chưa đánh giá. */
  @Prop({
    type: Number,
    default: null,
    min: 1,
    max: 5,
    validate: {
      validator: (v: number | null) => v === null || Number.isInteger(v),
      message: 'confidence must be an integer',
    },
  })
  confidence: number | null;

  @Prop({ type: Date, default: null })
  due_date: Date | null;

  @Prop({
    type: [ChecklistItemSchema],
    default: [],
    validate: maxItems(CARD_CHECKLIST_MAX),
  })
  checklist: ChecklistItem[];

  @Prop({
    type: [CardNoteSchema],
    default: [],
    validate: maxItems(CARD_NOTES_MAX),
  })
  notes: CardNote[];

  @Prop({ type: CardStatsSchema, default: () => ({}) })
  stats: CardStats;

  @Prop({ type: Date, default: Date.now })
  status_changed_at: Date;

  /** Set khi vào cột `is_done`, null khi kéo ra. */
  @Prop({ type: Date, default: null })
  completed_at: Date | null;

  @Prop({ type: Date, default: null })
  deleted_at: Date | null;

  created_at: Date;
  updated_at: Date;
}

export type CardDocument = HydratedDocument<Card>;
export const CardSchema = SchemaFactory.createForClass(Card);

// ESR: equality (board_id, deleted_at, status) → sort (position).
CardSchema.index({ board_id: 1, deleted_at: 1, status: 1, position: 1 });
CardSchema.index({ board_id: 1, label_ids: 1 });
// board_id làm tiền tố → mọi truy vấn $text bắt buộc lọc theo board. 'none' vì MongoDB không có stemmer tiếng Việt.
CardSchema.index(
  { board_id: 1, title: 'text', 'checklist.content': 'text' },
  { default_language: 'none', name: 'card_text_search' },
);
