import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { SoftDeleteRepository } from '../../common/database/soft-delete.repository.js';
import { Card } from './schemas/card.schema.js';

@Injectable()
export class CardsRepository extends SoftDeleteRepository<Card> {
  constructor(@InjectModel(Card.name) cardModel: Model<Card>) {
    super(cardModel);
  }
}
