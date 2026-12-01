import { hashPassword, verifyPassword } from '@/lib/auth/password';

describe('Password hashing utilities', () => {
  it('hashes a password with a random salt and verifies it', async () => {
    const plain = 'SuperSecret123!';
    const hash1 = await hashPassword(plain);
    const hash2 = await hashPassword(plain);

    expect(hash1).not.toBe(plain);
    expect(hash1).toContain(':');
    expect(hash1).not.toBe(hash2);

    await expect(verifyPassword(plain, hash1)).resolves.toBe(true);
    await expect(verifyPassword(plain, hash2)).resolves.toBe(true);
  });

  it('rejects an incorrect password', async () => {
    const hash = await hashPassword('CorrectPassword1');
    await expect(verifyPassword('WrongPassword1', hash)).resolves.toBe(false);
  });

  it('returns false for malformed stored hashes', async () => {
    await expect(verifyPassword('any', 'not-a-valid-hash')).resolves.toBe(false);
    await expect(verifyPassword('any', ':missing-salt')).resolves.toBe(false);
    await expect(verifyPassword('any', 'salt:short')).resolves.toBe(false);
  });
});
