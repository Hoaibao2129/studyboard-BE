import { jest } from '@jest/globals';
import {
  type ArgumentsHost,
  Logger,
  NotFoundException,
  PayloadTooLargeException,
} from '@nestjs/common';
import { Error as MongooseError, Mongoose } from 'mongoose';
import { ErrorCode } from '../enums/error-code.enum.js';
import { AppException } from '../errors/app.exception.js';
import {
  GlobalExceptionFilter,
  type ErrorResponseBody,
} from './global-exception.filter.js';

function run(exception: unknown) {
  const json = jest.fn<(body: ErrorResponseBody) => void>();
  const status = jest.fn<(code: number) => { json: typeof json }>(() => ({
    json,
  }));
  const host = {
    switchToHttp: () => ({
      getRequest: () => ({ method: 'POST', url: '/auth/login' }),
      getResponse: () => ({ status }),
    }),
  } as unknown as ArgumentsHost;

  new GlobalExceptionFilter().catch(exception, host);

  return { status: status.mock.calls[0]?.[0], body: json.mock.calls[0]![0] };
}

beforeAll(() => {
  jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
});

describe('GlobalExceptionFilter', () => {
  it('[AC-AUTH-05] AppException → its status, code, message and details', () => {
    const { status, body } = run(
      new AppException(ErrorCode.AUTH_INVALID_CREDENTIALS),
    );

    expect(status).toBe(401);
    expect(body).toMatchObject({
      statusCode: 401,
      code: ErrorCode.AUTH_INVALID_CREDENTIALS,
      message: 'Email hoặc mật khẩu không đúng',
      details: null,
      path: '/auth/login',
    });
    expect(Date.parse(body.timestamp)).not.toBeNaN();
  });

  it('[AC-AUTH-03] VALIDATION_FAILED keeps field details', () => {
    const details = [{ field: 'email', message: 'Invalid email' }];
    const { status, body } = run(
      new AppException(ErrorCode.VALIDATION_FAILED, details),
    );

    expect(status).toBe(400);
    expect(body.details).toEqual(details);
  });

  it('other Nest HttpException → mapped generic code', () => {
    expect(run(new NotFoundException()).body).toMatchObject({
      statusCode: 404,
      code: ErrorCode.NOT_FOUND,
    });
    expect(run(new PayloadTooLargeException()).body).toMatchObject({
      statusCode: 413,
      code: ErrorCode.BAD_REQUEST,
    });
  });

  it('Mongo duplicate key → 409 DUPLICATE_RESOURCE with field names only', () => {
    const error = Object.assign(
      new Error('E11000 duplicate key error collection: users index: email_1'),
      {
        code: 11000,
        keyValue: { email: 'bao@example.com' },
      },
    );
    const { status, body } = run(error);

    expect(status).toBe(409);
    expect(body.code).toBe(ErrorCode.DUPLICATE_RESOURCE);
    expect(body.details).toEqual({ fields: ['email'] });
    expect(JSON.stringify(body)).not.toContain('bao@example.com');
  });

  it('Mongoose CastError → 400 INVALID_ID', () => {
    const { body } = run(new MongooseError.CastError('ObjectId', 'abc', '_id'));
    expect(body).toMatchObject({ statusCode: 400, code: ErrorCode.INVALID_ID });
  });

  it('Mongoose ValidationError → 400 VALIDATION_FAILED with path + message', async () => {
    const mongoose = new Mongoose();
    const Model = mongoose.model(
      'Thing',
      new mongoose.Schema({ name: { type: String, required: true } }),
    );
    const error = await new Model({}).validate().catch((e: unknown) => e);

    const { body } = run(error);

    expect(body.code).toBe(ErrorCode.VALIDATION_FAILED);
    expect(body.details).toEqual([
      { field: 'name', message: expect.any(String) },
    ]);
  });

  it('unknown error → 500 INTERNAL_ERROR without leaking the original message', () => {
    const { status, body } = run(
      new Error('connect ECONNREFUSED 10.0.0.5:27017'),
    );

    expect(status).toBe(500);
    expect(body.code).toBe(ErrorCode.INTERNAL_ERROR);
    expect(JSON.stringify(body)).not.toContain('ECONNREFUSED');
  });
});
