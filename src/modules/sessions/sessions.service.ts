import { Injectable } from '@nestjs/common';
import { Types } from 'mongoose';
import type {
  EntityId,
  LeanDoc,
} from '../../common/database/base.repository.js';
import type { Session, SessionDevice } from './schemas/session.schema.js';
import { SessionsRepository } from './sessions.repository.js';

export interface CreateSessionInput {
  sessionId: Types.ObjectId;
  userId: EntityId;
  refreshTokenHash: string;
  device: SessionDevice;
  expiresAt: Date;
}

@Injectable()
export class SessionsService {
  constructor(private readonly sessionsRepository: SessionsRepository) {}

  async create(input: CreateSessionInput): Promise<void> {
    await this.sessionsRepository.create({
      _id: input.sessionId,
      user_id: new Types.ObjectId(input.userId),
      refresh_token_hash: input.refreshTokenHash,
      device: input.device,
      expires_at: input.expiresAt,
    } as Partial<Session>);
  }

  findActiveWithHash(
    id: EntityId,
    now: Date = new Date(),
  ): Promise<LeanDoc<Session> | null> {
    return this.sessionsRepository.findActiveWithHash(id, now);
  }

  rotate(
    id: EntityId,
    currentHash: string,
    nextHash: string,
    expiresAt: Date,
    now: Date = new Date(),
  ): Promise<boolean> {
    return this.sessionsRepository.rotateRefreshToken(
      id,
      currentHash,
      nextHash,
      expiresAt,
      now,
    );
  }

  async revoke(id: EntityId, now: Date = new Date()): Promise<void> {
    await this.sessionsRepository.revokeById(id, now);
  }
}
