/**
 * Test HTTP toàn bộ app (Guard → Zod pipe → Controller → Service → filter) mà không cần MongoDB:
 * model Mongoose được thay bằng bản giả, kết nối DB được thay bằng object rỗng.
 */
import { jest } from '@jest/globals';
import { type INestApplication, Logger } from '@nestjs/common';
import { getConnectionToken, getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { Types } from 'mongoose';
import request from 'supertest';
import { configureApp } from './app.setup.js';
import { Activity } from './modules/activities/schemas/activity.schema.js';
import { Board } from './modules/boards/schemas/board.schema.js';
import { Card } from './modules/cards/schemas/card.schema.js';
import { Session } from './modules/sessions/schemas/session.schema.js';
import { User } from './modules/users/schemas/user.schema.js';

const ENV = {
  MONGODB_URI: 'mongodb://unused',
  JWT_ACCESS_SECRET: 'test-secret-'.repeat(4),
};

/** Query giả: chain trả lại chính nó, `exec()` trả `result`. */
const query = (result: unknown) => {
  const q: Record<string, unknown> = {};
  for (const m of ['lean', 'select', 'sort', 'skip', 'limit']) q[m] = () => q;
  q.exec = async () => result;
  return q;
};

/** Model giả tối thiểu: `new Model(data).save()` và vài static method dùng trong luồng test. */
function fakeModel(overrides: Record<string, unknown> = {}) {
  function Model(this: Record<string, unknown>, data: Record<string, unknown>) {
    const doc = {
      _id: new Types.ObjectId(),
      created_at: new Date(),
      updated_at: new Date(),
      ...data,
    };
    this.save = async () => ({ toObject: () => doc });
  }
  Object.assign(Model, {
    exists: () => query(null),
    findOne: () => query(null),
    find: () => query([]),
    updateOne: () => query({ modifiedCount: 1 }),
    insertMany: async (docs: unknown[]) =>
      docs.map((d) => ({ toObject: () => d })),
    deleteOne: () => query({ deletedCount: 1 }),
    ...overrides,
  });
  return Model;
}

let app: INestApplication;
const boardFind = jest.fn(() => query([]));

beforeAll(async () => {
  // ConfigModule.forRoot đọc env ngay lúc import AppModule → gán env trước rồi mới import.
  Object.assign(process.env, ENV);
  const { AppModule } = await import('./app.module.js');
  jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);

  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(getConnectionToken())
    .useValue({})
    .overrideProvider(getModelToken(User.name))
    .useValue(fakeModel())
    .overrideProvider(getModelToken(Session.name))
    .useValue(fakeModel())
    .overrideProvider(getModelToken(Board.name))
    .useValue(fakeModel({ find: boardFind }))
    .overrideProvider(getModelToken(Card.name))
    .useValue(fakeModel())
    .overrideProvider(getModelToken(Activity.name))
    .useValue(fakeModel())
    .compile();

  app = moduleRef.createNestApplication();
  configureApp(app);
  await app.init();
});

afterAll(async () => {
  await app?.close();
});

async function registerAndGetToken() {
  const res = await request(app.getHttpServer()).post('/auth/register').send({
    email: 'Bao@Example.com',
    password: 'matkhau123',
    name: 'Hoài Bảo',
  });
  return res.body as {
    accessToken: string;
    refreshToken: string;
    user: { email: string };
  };
}

describe('HTTP (no DB)', () => {
  it('[AC-AUTH-01] POST /auth/register → 201 with user and tokens', async () => {
    const res = await request(app.getHttpServer()).post('/auth/register').send({
      email: 'Bao@Example.com',
      password: 'matkhau123',
      name: 'Hoài Bảo',
    });

    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({
      email: 'bao@example.com',
      name: 'Hoài Bảo',
    });
    expect(res.body).toMatchObject({ expiresIn: 900 });
    expect(typeof res.body.accessToken).toBe('string');
    expect(JSON.stringify(res.body)).not.toContain('matkhau123');
  });

  it('[AC-AUTH-03] invalid register body → 400 VALIDATION_FAILED with field details', async () => {
    const res = await request(app.getHttpServer())
      .post('/auth/register')
      .send({ email: 'bao', password: '123', name: '' });

    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({
      statusCode: 400,
      code: 'VALIDATION_FAILED',
      path: '/auth/register',
    });
    expect(res.body.details.map((d: { field: string }) => d.field)).toEqual([
      'email',
      'password',
      'name',
    ]);
  });

  it('[AC-AUTH-05] unknown email → 401 AUTH_INVALID_CREDENTIALS', async () => {
    const res = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'nobody@example.com', password: 'matkhau123' });

    expect(res.status).toBe(401);
    expect(res.body.code).toBe('AUTH_INVALID_CREDENTIALS');
  });

  it('[AC-AUTH-08] malformed refresh token → 401 AUTH_INVALID_REFRESH_TOKEN', async () => {
    const res = await request(app.getHttpServer())
      .post('/auth/refresh')
      .send({ refreshToken: 'garbage' });

    expect(res.status).toBe(401);
    expect(res.body.code).toBe('AUTH_INVALID_REFRESH_TOKEN');
  });

  it('[AC-AUTH-09] POST /auth/logout with a valid token → 204', async () => {
    const { accessToken } = await registerAndGetToken();
    const res = await request(app.getHttpServer())
      .post('/auth/logout')
      .set('Authorization', `Bearer ${accessToken}`);

    expect(res.status).toBe(204);
  });

  it('[AC-AUTH-11] [AC-BRD-04] protected routes without a token → 401 UNAUTHORIZED', async () => {
    for (const [method, path] of [
      ['get', '/auth/me'],
      ['get', '/boards'],
      ['post', '/boards'],
    ] as const) {
      const res = await request(app.getHttpServer())[method](path);
      expect(res.status).toBe(401);
      expect(res.body.code).toBe('UNAUTHORIZED');
    }
  });

  it('[AC-BRD-01] POST /boards → 201 board in FE shape', async () => {
    const { accessToken } = await registerAndGetToken();
    const res = await request(app.getHttpServer())
      .post('/boards')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        title: 'System Design',
        color: 'green',
        labels: [{ name: 'Cache', color: 'teal' }],
      });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      title: 'System Design',
      description: '',
      color: 'green',
      labels: [{ name: 'Cache', color: 'teal' }],
      progress: { done: 0, total: 0 },
    });
  });

  it('[AC-BRD-03] POST /boards with backend_roadmap → progress counts the template checklist', async () => {
    const { accessToken } = await registerAndGetToken();
    const res = await request(app.getHttpServer())
      .post('/boards')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ title: 'Backend', template: 'backend_roadmap' });

    expect(res.status).toBe(201);
    expect(res.body.progress.total).toBeGreaterThan(100);
  });

  it('[AC-BRD-02] invalid board → 400 with nested field path', async () => {
    const { accessToken } = await registerAndGetToken();
    const res = await request(app.getHttpServer())
      .post('/boards')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ title: '', labels: [{ name: '', color: 'red' }] });

    expect(res.status).toBe(400);
    expect(res.body.details.map((d: { field: string }) => d.field)).toEqual([
      'title',
      'labels.0.name',
    ]);
  });

  it('[AC-BRD-05] [AC-BRD-07] GET /boards?q= → summaries, filtered by the user', async () => {
    const { accessToken } = await registerAndGetToken();
    boardFind.mockReturnValueOnce(
      query([
        {
          _id: new Types.ObjectId(),
          name: 'System Design',
          color: 'blue',
          stats: { card_count: 33, checklist_total: 160, checklist_done: 19 },
        },
      ]),
    );

    const res = await request(app.getHttpServer())
      .get('/boards')
      .query({ q: ' SYSTEM ' })
      .set('Authorization', `Bearer ${accessToken}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual([
      expect.objectContaining({
        title: 'System Design',
        cardCount: 33,
        masteredPercent: 12,
      }),
    ]);
    const [filter] = boardFind.mock.calls.at(-1) as unknown as [
      Record<string, unknown>,
    ];
    expect(filter).toMatchObject({
      name: { $regex: 'SYSTEM', $options: 'i' },
      deleted_at: null,
    });
  });
});
