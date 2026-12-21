import { Injectable } from '@nestjs/common';
import type {
  EntityId,
  LeanDoc,
} from '../../common/database/base.repository.js';
import { User } from './schemas/user.schema.js';
import { UsersRepository } from './users.repository.js';

export interface UserResponse {
  _id: string;
  email: string;
  name: string;
}

export interface CreateUserWithPasswordInput {
  email: string;
  name: string;
  passwordHash: string;
}

@Injectable()
export class UsersService {
  constructor(private readonly usersRepository: UsersRepository) {}

  /** `email` đã được chuẩn hoá (trim + lowercase) ở Zod. */
  existsByEmail(email: string): Promise<boolean> {
    return this.usersRepository.existsByEmail(email);
  }

  createWithPassword(
    input: CreateUserWithPasswordInput,
  ): Promise<LeanDoc<User>> {
    return this.usersRepository.create({
      email: input.email,
      display_name: input.name,
      password_hash: input.passwordHash,
    });
  }

  findByEmailWithPassword(email: string): Promise<LeanDoc<User> | null> {
    return this.usersRepository.findByEmailWithPassword(email);
  }

  findById(id: EntityId): Promise<LeanDoc<User> | null> {
    return this.usersRepository.findById(id);
  }

  async touchLastLogin(id: EntityId, at: Date = new Date()): Promise<void> {
    await this.usersRepository.touchLastLogin(id, at);
  }

  toResponse(user: LeanDoc<User>): UserResponse {
    return {
      _id: user._id.toString(),
      email: user.email,
      name: user.display_name,
    };
  }
}
