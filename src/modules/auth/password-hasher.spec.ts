import { PasswordHasher } from './password-hasher.js';

const hasher = new PasswordHasher();

describe('PasswordHasher', () => {
  it('[AC-AUTH-01] stores a salted scrypt hash, never the plain password', async () => {
    const a = await hasher.hash('matkhau123');
    const b = await hasher.hash('matkhau123');

    expect(a).toMatch(/^scrypt\$16384\$8\$1\$[^$]+\$[^$]+$/);
    expect(a).not.toContain('matkhau123');
    expect(a).not.toBe(b);
  });

  it('[AC-AUTH-05] verifies the right password and rejects a wrong one', async () => {
    const stored = await hasher.hash('matkhau123');

    await expect(hasher.verify('matkhau123', stored)).resolves.toBe(true);
    await expect(hasher.verify('matkhau124', stored)).resolves.toBe(false);
  });

  it('rejects a stored value in an unknown format', async () => {
    await expect(hasher.verify('x', 'bcrypt$abc')).resolves.toBe(false);
  });
});
