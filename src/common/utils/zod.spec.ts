import { z } from 'zod';
import { EmailSchema, issuesToFieldErrors, ObjectIdSchema } from './zod.js';

describe('issuesToFieldErrors', () => {
  it('[AC-AUTH-03] joins nested paths with dots', () => {
    const result = z
      .object({
        labels: z.array(z.object({ name: z.string().min(1, 'Bắt buộc') })),
      })
      .safeParse({ labels: [{ name: '' }] });

    expect(issuesToFieldErrors(result.error!.issues)).toEqual([
      { field: 'labels.0.name', message: 'Bắt buộc' },
    ]);
  });

  it('accepts path segments given as { key } objects and empty paths', () => {
    expect(
      issuesToFieldErrors([
        { message: 'a', path: [{ key: 'title' }] },
        { message: 'b' },
      ]),
    ).toEqual([
      { field: 'title', message: 'a' },
      { field: '', message: 'b' },
    ]);
  });
});

describe('EmailSchema / ObjectIdSchema', () => {
  it('trims and lowercases email before validating', () => {
    expect(EmailSchema.parse('  Bao@Example.COM ')).toBe('bao@example.com');
    expect(EmailSchema.safeParse('not-an-email').success).toBe(false);
  });

  it('accepts only 24-hex ids', () => {
    expect(ObjectIdSchema.safeParse('64b7f0c2a1b2c3d4e5f60718').success).toBe(
      true,
    );
    expect(ObjectIdSchema.safeParse('123').success).toBe(false);
  });
});
