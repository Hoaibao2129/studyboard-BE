import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import {
  Board,
  BoardSchema,
} from '../../modules/boards/schemas/board.schema.js';
import { Card, CardSchema } from '../../modules/cards/schemas/card.schema.js';
import { User, UserSchema } from '../../modules/users/schemas/user.schema.js';

/** Module riêng cho script seed: chỉ kết nối DB + model cần dùng, không nạp controller/service của app. */
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        uri: config.getOrThrow<string>('MONGODB_URI'),
      }),
    }),
    MongooseModule.forFeature([
      { name: User.name, schema: UserSchema },
      { name: Board.name, schema: BoardSchema },
      { name: Card.name, schema: CardSchema },
    ]),
  ],
})
export class SeedRoadmapModule {}
