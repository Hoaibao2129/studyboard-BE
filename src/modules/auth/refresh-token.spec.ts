import { Types } from 'mongoose';
import {
  generateRefreshToken,
  hashRefreshSecret,
  parseRefreshToken,
} from './refresh-token.js';

describe('refresh token', () => {
  it('[AC-AUTH-07] round-trips the session id and hashes the secret', () => {
    const sessionId = new Types.ObjectId();
    const { token, secretHash } = generateRefreshToken(sessionId);

    const parsed = parseRefreshToken(token);

    expect(parsed?.sessionId).toBe(sessionId.toString());
    expect(hashRefreshSecret(parsed!.secret)).toBe(secretHash);
    expect(token).not.toContain(secretHash);
  });

  it.each([
    '',
    'abc',
    'not-an-id.secret',
    `${new Types.ObjectId().toString()}.short`,
  ])('[AC-AUTH-08] rejects malformed token %p', (token) => {
    expect(parseRefreshToken(token)).toBeNull();
  });
});
