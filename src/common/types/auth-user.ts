/** Danh tính lấy từ access token, gắn vào `request.user` bởi JwtAuthGuard. */
export interface AuthUser {
  userId: string;
  sessionId: string;
}

/** Payload của access token JWT. */
export interface AccessTokenPayload {
  sub: string;
  sid: string;
}
