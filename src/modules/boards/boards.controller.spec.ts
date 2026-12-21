import { jest } from '@jest/globals';
import { GUARDS_METADATA } from '@nestjs/common/constants.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { BoardsController } from './boards.controller.js';
import type { BoardResponse } from './boards.mapper.js';
import type { BoardsService } from './boards.service.js';
import { CreateBoardSchema } from './dto/create-board.dto.js';

function setup() {
  const service = {
    create: jest.fn<BoardsService['create']>(),
    list: jest.fn<BoardsService['list']>(),
  };
  return {
    service,
    controller: new BoardsController(service as unknown as BoardsService),
  };
}

const USER = { userId: 'u1', sessionId: 's1' };

describe('BoardsController', () => {
  it('[AC-BRD-04] every route is behind JwtAuthGuard', () => {
    expect(Reflect.getMetadata(GUARDS_METADATA, BoardsController)).toEqual([
      JwtAuthGuard,
    ]);
  });

  it('[AC-BRD-01] create passes the user id from the token and the body', async () => {
    const { service, controller } = setup();
    const response = { _id: 'b1' } as BoardResponse;
    service.create.mockResolvedValue(response);
    const body = CreateBoardSchema.parse({ title: 'System Design' });

    await expect(controller.create(USER, body)).resolves.toBe(response);
    expect(service.create).toHaveBeenCalledWith('u1', body);
  });

  it('[AC-BRD-05] list passes the user id and query', async () => {
    const { service, controller } = setup();
    service.list.mockResolvedValue([]);

    await expect(controller.list(USER, { q: 'system' })).resolves.toEqual([]);
    expect(service.list).toHaveBeenCalledWith('u1', { q: 'system' });
  });
});
