/**
 * Import lộ trình ôn tập từ file JSON vào DB: 1 board + các thẻ (checklist embed).
 *
 *   npm run seed:roadmap -- --email you@example.com [--name "Tên"] [--file <đường dẫn JSON>] [--replace]
 *
 * - Mặc định đọc lộ trình Backend dùng chung với API tạo board (src/modules/boards/templates/backend-roadmap.json).
 *
 * - User theo --email chưa có thì tạo mới (không mật khẩu) và làm owner board.
 * - Owner đã có board cùng `template` (chưa xoá) → bỏ qua; thêm --replace để xoá board cũ + thẻ của nó rồi import lại.
 * - Không dùng transaction (cần replica set): ghi thẻ lỗi thì xoá board vừa tạo.
 */
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { getModelToken } from '@nestjs/mongoose';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import type { Model } from 'mongoose';
import { Board } from '../../modules/boards/schemas/board.schema.js';
import { Card } from '../../modules/cards/schemas/card.schema.js';
import { User } from '../../modules/users/schemas/user.schema.js';
import { BACKEND_ROADMAP_FILE } from '../../modules/boards/templates/backend-roadmap.template.js';
import { parseRoadmapTemplate } from '../../modules/boards/templates/roadmap-template.schema.js';
import { buildRoadmapDocs } from './build-roadmap-docs.js';
import { SeedRoadmapModule } from './seed-roadmap.module.js';

const logger = new Logger('SeedRoadmap');

async function loadSeed(file: string) {
  const path = resolve(file);
  return parseRoadmapTemplate(JSON.parse(await readFile(path, 'utf8')), path);
}

async function run() {
  const { values } = parseArgs({
    options: {
      email: { type: 'string' },
      name: { type: 'string' },
      file: { type: 'string', default: BACKEND_ROADMAP_FILE },
      replace: { type: 'boolean', default: false },
    },
  });
  if (!values.email) throw new Error('Missing --email <owner email>');
  const email = values.email.trim().toLowerCase();

  const seed = await loadSeed(values.file);

  const app = await NestFactory.createApplicationContext(SeedRoadmapModule, {
    logger: ['error', 'warn', 'log'],
  });
  try {
    const userModel = app.get<Model<User>>(getModelToken(User.name));
    const boardModel = app.get<Model<Board>>(getModelToken(Board.name));
    const cardModel = app.get<Model<Card>>(getModelToken(Card.name));

    let owner = await userModel.findOne({ email }).lean().exec();
    if (!owner) {
      const created = await userModel.create({
        email,
        display_name: values.name?.trim() || email.split('@')[0],
      });
      owner = created.toObject();
      logger.log(`Created user ${email}`);
    }

    const existing = await boardModel
      .findOne({
        owner_id: owner._id,
        template: seed.board.template,
        deleted_at: null,
      })
      .lean()
      .exec();
    if (existing) {
      if (!values.replace) {
        logger.warn(
          `Board "${existing.name}" (${String(existing._id)}) already exists for ${email} — skipped. Use --replace to re-import.`,
        );
        return;
      }
      const removed = await cardModel.deleteMany({ board_id: existing._id });
      await boardModel.deleteOne({ _id: existing._id });
      logger.log(
        `Removed old board ${String(existing._id)} and ${removed.deletedCount} cards`,
      );
    }

    const { board, cards } = buildRoadmapDocs(seed, owner._id);
    await boardModel.create(board);
    try {
      await cardModel.insertMany(cards);
    } catch (error) {
      await cardModel.deleteMany({ board_id: board._id });
      await boardModel.deleteOne({ _id: board._id });
      throw error;
    }

    logger.log(
      `Imported board "${board.name}" (${String(board._id)}): ${board.stats.card_count} cards, ${board.stats.checklist_total} checklist items`,
    );
  } finally {
    await app.close();
  }
}

run().catch((error: unknown) => {
  logger.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
