import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CardsRepository } from './cards.repository.js';
import { CardsService } from './cards.service.js';
import { Card, CardSchema } from './schemas/card.schema.js';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: Card.name, schema: CardSchema }]),
  ],
  providers: [CardsRepository, CardsService],
  exports: [CardsService],
})
export class CardsModule {}
