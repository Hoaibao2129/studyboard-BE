import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { type Model, type QueryFilter, Types } from 'mongoose';
import type {
  EntityId,
  LeanDoc,
} from '../../common/database/base.repository.js';
import { SoftDeleteRepository } from '../../common/database/soft-delete.repository.js';
import { escapeRegex } from '../../common/utils/escape-regex.js';
import { Board } from './schemas/board.schema.js';

@Injectable()
export class BoardsRepository extends SoftDeleteRepository<Board> {
  constructor(@InjectModel(Board.name) boardModel: Model<Board>) {
    super(boardModel);
  }

  /** Board user là thành viên, mới cập nhật lên đầu; `keyword` khớp một phần tên, không phân biệt hoa thường. */
  findByMember(userId: EntityId, keyword?: string): Promise<LeanDoc<Board>[]> {
    const filter: QueryFilter<Board> = {
      'members.user_id': new Types.ObjectId(userId),
    };
    if (keyword) filter.name = { $regex: escapeRegex(keyword), $options: 'i' };
    return this.findMany(filter, undefined, { sort: { updated_at: -1 } });
  }
}
