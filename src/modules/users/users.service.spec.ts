import { jest } from '@jest/globals';
import { Types } from 'mongoose';
import type { LeanDoc } from '../../common/database/base.repository.js';
import type { User } from './schemas/user.schema.js';
import type { UsersRepository } from './users.repository.js';
import { UsersService } from './users.service.js';

function setup() {
  const repo = {
    existsByEmail: jest.fn<UsersRepository['existsByEmail']>(),
    create: jest.fn<UsersRepository['create']>(),
    findByEmailWithPassword:
      jest.fn<UsersRepository['findByEmailWithPassword']>(),
    findById: jest.fn<UsersRepository['findById']>(),
    touchLastLogin: jest.fn<UsersRepository['touchLastLogin']>(),
  };
  return {
    repo,
    service: new UsersService(repo as unknown as UsersRepository),
  };
}

describe('UsersService', () => {
  it('[AC-AUTH-01] createWithPassword maps name → display_name and stores only the hash', async () => {
    const { repo, service } = setup();
    repo.create.mockResolvedValue({} as LeanDoc<User>);

    await service.createWithPassword({
      email: 'bao@example.com',
      name: 'Hoài Bảo',
      passwordHash: 'scrypt$x',
    });

    expect(repo.create).toHaveBeenCalledWith({
      email: 'bao@example.com',
      display_name: 'Hoài Bảo',
      password_hash: 'scrypt$x',
    });
  });

  it('[AC-AUTH-10] toResponse exposes only _id, email, name', () => {
    const { service } = setup();
    const _id = new Types.ObjectId();
    const user = {
      _id,
      email: 'bao@example.com',
      display_name: 'Hoài Bảo',
      password_hash: 'secret',
    } as LeanDoc<User>;

    expect(service.toResponse(user)).toEqual({
      _id: _id.toString(),
      email: 'bao@example.com',
      name: 'Hoài Bảo',
    });
  });

  it('[AC-AUTH-04] touchLastLogin forwards the timestamp', async () => {
    const { repo, service } = setup();
    repo.touchLastLogin.mockResolvedValue(true);
    const at = new Date('2026-12-21T07:00:00Z');

    await service.touchLastLogin('u1', at);

    expect(repo.touchLastLogin).toHaveBeenCalledWith('u1', at);
  });
});
