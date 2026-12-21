import { createHash, randomBytes } from 'node:crypto';
import type { Types } from 'mongoose';

const SECRET_BYTES = 32;
const TOKEN_PATTERN = /^([a-f\d]{24})\.([A-Za-z0-9_-]{43})$/;

export interface ParsedRefreshToken {
  sessionId: string;
  secret: string;
}

/** Chỉ lưu SHA-256 của phần bí mật vào DB. */
export function hashRefreshSecret(secret: string): string {
  return createHash('sha256').update(secret).digest('hex');
}

/** Refresh token opaque `<sessionId>.<32 byte base64url>` — mang sẵn id phiên để biết phiên nào cần thu hồi. */
export function generateRefreshToken(sessionId: Types.ObjectId | string): {
  token: string;
  secretHash: string;
} {
  const secret = randomBytes(SECRET_BYTES).toString('base64url');
  return {
    token: `${sessionId.toString()}.${secret}`,
    secretHash: hashRefreshSecret(secret),
  };
}

/** `null` nếu sai định dạng. */
export function parseRefreshToken(token: string): ParsedRefreshToken | null {
  const match = TOKEN_PATTERN.exec(token);
  return match ? { sessionId: match[1]!, secret: match[2]! } : null;
}
