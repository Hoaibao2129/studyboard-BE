import { Injectable } from '@nestjs/common';
import { Types } from 'mongoose';
import { CardsService, type NewCardInput } from '../cards/cards.service.js';
import { DEFAULT_BOARD_COLUMNS } from './boards.constants.js';
import {
  type BoardResponse,
  type BoardSummaryResponse,
  toBoardResponse,
  toBoardSummary,
} from './boards.mapper.js';
import { BoardsRepository } from './boards.repository.js';
import type { CreateBoardDto } from './dto/create-board.dto.js';
import type { ListBoardsQueryDto } from './dto/list-boards-query.dto.js';
import { BoardMemberRole } from './enums/board-member-role.enum.js';
import { BoardTemplate } from './enums/board-template.enum.js';
import type { Board } from './schemas/board.schema.js';
import { loadBackendRoadmap } from './templates/backend-roadmap.template.js';

const DONE_COLUMN_KEYS = new Set<string>(
  DEFAULT_BOARD_COLUMNS.filter((c) => c.is_done).map((c) => c.key),
);

@Injectable()
export class BoardsService {
  constructor(
    private readonly boardsRepository: BoardsRepository,
    private readonly cardsService: CardsService,
  ) {}

  async create(userId: string, dto: CreateBoardDto): Promise<BoardResponse> {
    const ownerId = new Types.ObjectId(userId);
    const cards = await this.templateCards(dto.template);

    const board = await this.boardsRepository.create({
      owner_id: ownerId,
      name: dto.title,
      description: dto.description,
      color: dto.color,
      columns: DEFAULT_BOARD_COLUMNS.map((column) => ({ ...column })),
      labels: dto.labels.map((label) => ({
        _id: new Types.ObjectId(),
        ...label,
      })),
      members: [
        {
          user_id: ownerId,
          role: BoardMemberRole.Owner,
          joined_at: new Date(),
        },
      ],
      stats: {
        card_count: cards.length,
        checklist_total: cards.reduce(
          (sum, card) => sum + card.checklist.length,
          0,
        ),
        checklist_done: 0,
      },
      template: dto.template === BoardTemplate.Empty ? null : dto.template,
    } satisfies Partial<Board>);

    if (cards.length > 0) {
      try {
        await this.cardsService.createManyForBoard(board._id, userId, cards);
      } catch (error) {
        // Không có transaction (cần replica set): gỡ board vừa tạo để không còn board thiếu thẻ.
        await this.boardsRepository.deleteById(board._id);
        throw error;
      }
    }

    return toBoardResponse(board);
  }

  async list(
    userId: string,
    query: ListBoardsQueryDto,
  ): Promise<BoardSummaryResponse[]> {
    const boards = await this.boardsRepository.findByMember(userId, query.q);
    return boards.map(toBoardSummary);
  }

  /** Thẻ tạo sẵn theo mẫu. Thẻ mẫu không gắn nhãn — nhãn của board là nhãn user nhập. */
  private async templateCards(
    template: BoardTemplate,
  ): Promise<NewCardInput[]> {
    if (template !== BoardTemplate.BackendRoadmap) return [];
    const roadmap = await loadBackendRoadmap();
    return roadmap.cards.map((card) => ({
      title: card.title,
      priority: card.priority,
      status: card.status,
      checklist: card.checklist,
      completed: DONE_COLUMN_KEYS.has(card.status),
    }));
  }
}
