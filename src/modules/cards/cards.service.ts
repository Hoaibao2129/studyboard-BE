import { Injectable } from '@nestjs/common';
import type { EntityId } from '../../common/database/base.repository.js';
import { buildNewCards, type NewCardInput } from './card-builder.js';
import { CardsRepository } from './cards.repository.js';
import type { Card } from './schemas/card.schema.js';

export type { NewCardInput } from './card-builder.js';

@Injectable()
export class CardsService {
  constructor(private readonly cardsRepository: CardsRepository) {}

  /** Tạo hàng loạt thẻ cho 1 board (vd. từ lộ trình mẫu). Trả số thẻ đã tạo. */
  async createManyForBoard(
    boardId: EntityId,
    createdBy: EntityId,
    items: NewCardInput[],
  ): Promise<number> {
    if (items.length === 0) return 0;
    const docs = buildNewCards(boardId, createdBy, items) as Partial<Card>[];
    const created = await this.cardsRepository.createMany(docs);
    return created.length;
  }
}
