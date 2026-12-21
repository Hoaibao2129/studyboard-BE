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
import { User } from '../../users/schemas/user.schema.js';
import {
  BOARD_DESCRIPTION_MAX_LENGTH,
  BOARD_LABEL_NAME_MAX_LENGTH,
  BOARD_TITLE_MAX_LENGTH,
} from '../boards.constants.js';
import { BoardColor } from '../enums/board-color.enum.js';
import { BoardMemberRole } from '../enums/board-member-role.enum.js';
import { LabelColor } from '../enums/label-color.enum.js';

/** Cột trạng thái. Thẻ lưu `key` của cột trong `cards.status`. */
@Schema(EMBEDDED_NO_ID_OPTIONS)
export class BoardColumn {
  @Prop({ required: true, trim: true, match: /^[a-z0-9_-]{1,32}$/ })
  key: string;

  @Prop({ required: true, trim: true, minlength: 1, maxlength: 50 })
  name: string;

  @Prop({ required: true })
  position: number;

  /** Thẻ chuyển vào cột này được tính là hoàn thành. */
  @Prop({ default: false })
  is_done: boolean;
}
export const BoardColumnSchema = SchemaFactory.createForClass(BoardColumn);

/** Nhãn có `_id` riêng — thẻ tham chiếu qua `cards.label_ids`. */
@Schema({ versionKey: false })
export class BoardLabel {
  _id: Types.ObjectId;

  @Prop({
    required: true,
    trim: true,
    minlength: 1,
    maxlength: BOARD_LABEL_NAME_MAX_LENGTH,
  })
  name: string;

  @Prop({ type: String, enum: LabelColor, required: true })
  color: LabelColor;
}
export const BoardLabelSchema = SchemaFactory.createForClass(BoardLabel);

@Schema(EMBEDDED_NO_ID_OPTIONS)
export class BoardMember {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: User.name, required: true })
  user_id: Types.ObjectId;

  @Prop({ type: String, enum: BoardMemberRole, required: true })
  role: BoardMemberRole;

  @Prop({ type: Date, default: Date.now })
  joined_at: Date;
}
export const BoardMemberSchema = SchemaFactory.createForClass(BoardMember);

/** Denormalize để màn danh sách board không phải đếm thẻ. Đối soát bằng CardsRepository.aggregateBoardStats. */
@Schema(EMBEDDED_NO_ID_OPTIONS)
export class BoardStats {
  @Prop({ default: 0, min: 0 })
  card_count: number;

  @Prop({ default: 0, min: 0 })
  checklist_total: number;

  @Prop({ default: 0, min: 0 })
  checklist_done: number;
}
export const BoardStatsSchema = SchemaFactory.createForClass(BoardStats);

@Schema({ ...BASE_SCHEMA_OPTIONS, collection: 'boards' })
export class Board {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: User.name, required: true })
  owner_id: Types.ObjectId;

  @Prop({
    required: true,
    trim: true,
    minlength: 1,
    maxlength: BOARD_TITLE_MAX_LENGTH,
  })
  name: string;

  @Prop({ type: String, default: '', maxlength: BOARD_DESCRIPTION_MAX_LENGTH })
  description: string;

  @Prop({ type: String, enum: BoardColor, default: BoardColor.Blue })
  color: BoardColor;

  @Prop({
    type: [BoardColumnSchema],
    default: [],
    validate: {
      validator: (columns: BoardColumn[]) =>
        new Set(columns.map((c) => c.key)).size === columns.length,
      message: 'Column keys must be unique within a board',
    },
  })
  columns: BoardColumn[];

  @Prop({ type: [BoardLabelSchema], default: [] })
  labels: BoardLabel[];

  /** Gồm cả owner. */
  @Prop({ type: [BoardMemberSchema], default: [] })
  members: BoardMember[];

  @Prop({ type: BoardStatsSchema, default: () => ({}) })
  stats: BoardStats;

  /** vd. "backend-roadmap" nếu tạo từ lộ trình mẫu. */
  @Prop({ type: String, default: null })
  template: string | null;

  @Prop({ type: Date, default: null })
  deleted_at: Date | null;

  created_at: Date;
  updated_at: Date;
}

export type BoardDocument = HydratedDocument<Board>;
export const BoardSchema = SchemaFactory.createForClass(Board);

BoardSchema.index({ 'members.user_id': 1, deleted_at: 1, updated_at: -1 });
