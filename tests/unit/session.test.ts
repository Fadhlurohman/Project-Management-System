import { jest } from '@jest/globals';
import { signSessionToken, verifySessionToken } from '@/lib/auth/session';

describe('Session JWT utilities', () => {
  it('signs and verifies a valid session token', async () => {
    const token = await signSessionToken({
      userId: '11111111-1111-4111-8111-111111111111',
      email: 'alice@example.com',
    });

    const payload = await verifySessionToken(token);
    expect(payload).not.toBeNull();
    expect(payload?.userId).toBe('11111111-1111-4111-8111-111111111111');
    expect(payload?.email).toBe('alice@example.com');
    expect(typeof payload?.exp).toBe('number');
  });

  it('rejects a tampered token', async () => {
    const token = await signSessionToken({
      userId: '11111111-1111-4111-8111-111111111111',
      email: 'alice@example.com',
    });
    const parts = token.split('.');
    const tampered = `${parts[0]}.${parts[1]}.tampered_signature`;

    await expect(verifySessionToken(tampered)).resolves.toBeNull();
  });

  it('rejects malformed tokens', async () => {
    await expect(verifySessionToken('invalid')).resolves.toBeNull();
    await expect(verifySessionToken('a.b')).resolves.toBeNull();
    await expect(verifySessionToken('')).resolves.toBeNull();
  });

  it('rejects an expired token', async () => {
    const nowSpy = jest.spyOn(Date, 'now').mockReturnValue(1_000_000_000_000);
    const token = await signSessionToken({
      userId: '11111111-1111-4111-8111-111111111111',
      email: 'alice@example.com',
    });
    nowSpy.mockRestore();

    await expect(verifySessionToken(token)).resolves.toBeNull();
  });
});
