import { z } from 'zod';
import { hasWorkspaceRole } from '@/lib/auth/workspace-rbac';
import { handleZodError, jsonCreated, jsonError, jsonOk } from '@/lib/api-response';

describe('RBAC and API response helpers', () => {
  it('checks allowed workspace roles accurately', () => {
    expect(hasWorkspaceRole('ADMIN', ['ADMIN', 'PROJECT_MANAGER'])).toBe(true);
    expect(hasWorkspaceRole('PROJECT_MANAGER', ['ADMIN', 'PROJECT_MANAGER'])).toBe(true);
    expect(hasWorkspaceRole('MEMBER', ['ADMIN', 'PROJECT_MANAGER'])).toBe(false);
  });

  it('formats jsonOk and jsonCreated envelopes consistently', async () => {
    const okRes = jsonOk({ hello: 'world' });
    expect(okRes.status).toBe(200);
    await expect(okRes.json()).resolves.toEqual({ data: { hello: 'world' } });

    const createdRes = jsonCreated({ id: '123' });
    expect(createdRes.status).toBe(201);
    await expect(createdRes.json()).resolves.toEqual({ data: { id: '123' } });
  });

  it('formats jsonError and handleZodError consistently', async () => {
    const errRes = jsonError('FORBIDDEN', 'Access denied', 403);
    expect(errRes.status).toBe(403);
    await expect(errRes.json()).resolves.toEqual({
      error: { code: 'FORBIDDEN', message: 'Access denied' },
    });

    const schema = z.object({ name: z.string().min(3) });
    const parsed = schema.safeParse({ name: 'a' });
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      const zodRes = handleZodError(parsed.error);
      expect(zodRes.status).toBe(400);
      const body = await zodRes.json();
      expect(body.error.code).toBe('VALIDATION_ERROR');
      expect(body.error.details.name).toBeDefined();
    }
  });
});
