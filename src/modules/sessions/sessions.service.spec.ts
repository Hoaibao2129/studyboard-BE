import { jest } from '@jest/globals';
import { Types } from 'mongoose';
import type { LeanDoc } from '../../common/database/base.repository.js';
import type { Session } from './schemas/session.schema.js';
import type { SessionsRepository } from './sessions.repository.js';
import { SessionsService } from './sessions.service.js';

function setup() {
  const repo = {
    create: jest.fn<SessionsRepository['create']>(),
    findActiveWithHash: jest.fn<SessionsRepository['findActiveWithHash']>(),
    rotateRefreshToken: jest.fn<SessionsRepository['rotateRefreshToken']>(),
    revokeById: jest.fn<SessionsRepository['revokeById']>(),
  };
  return {
    repo,
    service: new SessionsService(repo as unknown as SessionsRepository),
  };
}

describe('SessionsService', () => {
  it('[AC-AUTH-04] create stores the given session id and only the token hash', async () => {
    const { repo, service } = setup();
    repo.create.mockResolvedValue({} as LeanDoc<Session>);
    const sessionId = new Types.ObjectId();
    const userId = new Types.ObjectId();
    const expiresAt = new Date('2027-01-20T00:00:00Z');

    await service.create({
      sessionId,
      userId: userId.toString(),
      refreshTokenHash: 'hash',
      device: { user_agent: 'jest', ip: '127.0.0.1' },
      expiresAt,
    });

    expect(repo.create).toHaveBeenCalledWith({
      _id: sessionId,
      user_id: userId,
      refresh_token_hash: 'hash',
      device: { user_agent: 'jest', ip: '127.0.0.1' },
      expires_at: expiresAt,
    });
  });

  it('[AC-AUTH-07] rotate returns false when the current hash no longer matches', async () => {
    const { repo, service } = setup();
    repo.rotateRefreshToken.mockResolvedValue(false);

    await expect(service.rotate('s1', 'old', 'new', new Date())).resolves.toBe(
      false,
    );
  });

  it('[AC-AUTH-09] revoke marks the session revoked', async () => {
    const { repo, service } = setup();
    repo.revokeById.mockResolvedValue(true);
    const now = new Date();

    await service.revoke('s1', now);

    expect(repo.revokeById).toHaveBeenCalledWith('s1', now);
  });
});
