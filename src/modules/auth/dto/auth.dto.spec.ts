import { issuesToFieldErrors } from '../../../common/utils/zod.js';
import { LoginSchema } from './login.dto.js';
import { RefreshSchema } from './refresh.dto.js';
import { RegisterSchema } from './register.dto.js';

const fieldsOf = (result: {
  error?: { issues: Parameters<typeof issuesToFieldErrors>[0] };
}) => issuesToFieldErrors(result.error?.issues ?? []).map((d) => d.field);

describe('auth DTOs', () => {
  it('[AC-AUTH-01] RegisterSchema normalizes email and trims name', () => {
    expect(
      RegisterSchema.parse({
        email: ' Bao@Example.com ',
        password: 'matkhau123',
        name: '  Hoài Bảo ',
      }),
    ).toEqual({
      email: 'bao@example.com',
      password: 'matkhau123',
      name: 'Hoài Bảo',
    });
  });

  it('[AC-AUTH-03] RegisterSchema reports bad email, short password and empty name by field', () => {
    const result = RegisterSchema.safeParse({
      email: 'bao',
      password: '1234567',
      name: '   ',
    });
    expect(fieldsOf(result)).toEqual(['email', 'password', 'name']);
  });

  it('[AC-AUTH-03] RegisterSchema rejects a password longer than 72 characters', () => {
    const result = RegisterSchema.safeParse({
      email: 'a@b.co',
      password: 'x'.repeat(73),
      name: 'A',
    });
    expect(fieldsOf(result)).toEqual(['password']);
  });

  it('LoginSchema does not enforce the minimum password length', () => {
    expect(
      LoginSchema.safeParse({ email: 'a@b.co', password: 'x' }).success,
    ).toBe(true);
    expect(
      LoginSchema.safeParse({ email: 'a@b.co', password: '' }).success,
    ).toBe(false);
  });

  it('RefreshSchema requires a non-empty token', () => {
    expect(RefreshSchema.safeParse({ refreshToken: '' }).success).toBe(false);
  });
});
