import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import {
  Schema as MongooseSchema,
  type HydratedDocument,
  Types,
} from 'mongoose';
import { CREATED_ONLY_SCHEMA_OPTIONS } from '../../../common/database/schema-options.js';
import { Board } from '../../boards/schemas/board.schema.js';
import { Card } from '../../cards/schemas/card.schema.js';
import { User } from '../../users/schemas/user.schema.js';
import { ActivityType } from '../enums/activity-type.enum.js';

/** Log chỉ ghi thêm, không sửa. Tách collection riêng vì tăng vô hạn theo thời gian. */
@Schema({ ...CREATED_ONLY_SCHEMA_OPTIONS, collection: 'activities' })
export class Activity {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: User.name, required: true })
  user_id: Types.ObjectId;

  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: Board.name,
    required: true,
  })
  board_id: Types.ObjectId;

  /** null nếu là thao tác trên board. */
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: Card.name, default: null })
  card_id: Types.ObjectId | null;

  @Prop({ type: String, enum: ActivityType, required: true })
  type: ActivityType;

  /** Snapshot để hiển thị, không cần join (vd. card_title, item_content, from, to). */
  @Prop({ type: MongooseSchema.Types.Mixed, default: () => ({}) })
  data: Record<string, unknown>;

  created_at: Date;
}

export type ActivityDocument = HydratedDocument<Activity>;
export const ActivitySchema = SchemaFactory.createForClass(Activity);

ActivitySchema.index({ user_id: 1, created_at: -1 });
ActivitySchema.index({ board_id: 1, created_at: -1 });
ActivitySchema.index({ card_id: 1, created_at: -1 });
