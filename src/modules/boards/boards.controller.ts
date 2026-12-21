import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import type { AuthUser } from '../../common/types/auth-user.js';
import { BoardsService } from './boards.service.js';
import {
  type CreateBoardDto,
  CreateBoardSchema,
} from './dto/create-board.dto.js';
import {
  type ListBoardsQueryDto,
  ListBoardsQuerySchema,
} from './dto/list-boards-query.dto.js';
import { BoardColor } from './enums/board-color.enum.js';
import { BoardTemplate } from './enums/board-template.enum.js';
import { LabelColor } from './enums/label-color.enum.js';

@ApiTags('boards')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('boards')
export class BoardsController {
  constructor(private readonly boardsService: BoardsService) {}

  @Post()
  @ApiOperation({ summary: 'Tạo board (trống hoặc từ lộ trình Backend)' })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['title'],
      properties: {
        title: { type: 'string', minLength: 1, maxLength: 100 },
        description: { type: 'string', maxLength: 300, default: '' },
        color: {
          type: 'string',
          enum: Object.values(BoardColor),
          default: BoardColor.Blue,
        },
        labels: {
          type: 'array',
          maxItems: 10,
          items: {
            type: 'object',
            required: ['name', 'color'],
            properties: {
              name: { type: 'string', minLength: 1, maxLength: 30 },
              color: { type: 'string', enum: Object.values(LabelColor) },
            },
          },
        },
        template: {
          type: 'string',
          enum: Object.values(BoardTemplate),
          default: BoardTemplate.Empty,
        },
      },
    },
  })
  @ApiResponse({
    status: 201,
    description:
      '{ _id, title, description, color, labels: [{ _id, name, color }], progress: { done, total }, createdAt, updatedAt }',
  })
  @ApiResponse({ status: 400, description: 'VALIDATION_FAILED' })
  @ApiResponse({ status: 401, description: 'UNAUTHORIZED' })
  create(
    @CurrentUser() user: AuthUser,
    @Body({ schema: CreateBoardSchema }) body: CreateBoardDto,
  ) {
    return this.boardsService.create(user.userId, body);
  }

  @Get()
  @ApiOperation({ summary: 'Danh sách board của tôi, mới cập nhật lên đầu' })
  @ApiQuery({
    name: 'q',
    required: false,
    description: 'Tìm theo tên (khớp một phần, không phân biệt hoa thường)',
  })
  @ApiResponse({
    status: 200,
    description: '[{ _id, title, color, cardCount, masteredPercent }]',
  })
  @ApiResponse({ status: 401, description: 'UNAUTHORIZED' })
  list(
    @CurrentUser() user: AuthUser,
    @Query({ schema: ListBoardsQuerySchema }) query: ListBoardsQueryDto,
  ) {
    return this.boardsService.list(user.userId, query);
  }
}
