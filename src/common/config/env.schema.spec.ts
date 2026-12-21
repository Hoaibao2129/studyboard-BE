import { validateEnv } from './env.schema.js';

const base = {
  MONGODB_URI: 'mongodb://localhost:27017/study_board',
  JWT_ACCESS_SECRET: 'x'.repeat(32),
};

describe('validateEnv', () => {
  it('applies defaults and converts the access token TTL to seconds', () => {
    expect(validateEnv(base)).toEqual({
      ...base,
      PORT: 3000,
      JWT_ACCESS_TTL: 900,
      REFRESH_TOKEN_TTL_DAYS: 30,
      CORS_ORIGIN: 'http://localhost:5173',
    });
  });

  it.each([
    ['900', 900],
    ['30s', 30],
    ['2h', 7200],
    ['7d', 604_800],
  ])('parses JWT_ACCESS_TTL=%s', (value, seconds) => {
    expect(validateEnv({ ...base, JWT_ACCESS_TTL: value }).JWT_ACCESS_TTL).toBe(
      seconds,
    );
  });

  it.each([
    ['missing secret', { MONGODB_URI: base.MONGODB_URI }],
    ['short secret', { ...base, JWT_ACCESS_SECRET: 'short' }],
    ['missing MONGODB_URI', { JWT_ACCESS_SECRET: base.JWT_ACCESS_SECRET }],
    ['bad TTL', { ...base, JWT_ACCESS_TTL: '15 minutes' }],
  ])('throws on %s', (_label, config) => {
    expect(() => validateEnv(config)).toThrow('Invalid environment variables');
  });
});
