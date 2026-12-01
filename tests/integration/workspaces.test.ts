import type http from 'node:http';
import { createTestApiServer } from '../helpers/api-server';
import { closeTestDatabase, resetTestDatabase } from '../helpers/db';
import { registerTestUser } from '../helpers/fixtures';

describe('API Integration: Workspaces & Members (/api/workspaces/*)', () => {
  let server: http.Server;

  beforeAll(async () => {
    server = createTestApiServer();
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  });

  beforeEach(async () => {
    await resetTestDatabase();
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve())),
    );
    await closeTestDatabase();
  });

  it('allows creating a workspace and assigns creator as ADMIN', async () => {
    const admin = await registerTestUser(server, {
      name: 'Alice Admin',
      email: 'alice@example.com',
    });

    const createRes = await admin.agent.post('/api/workspaces').send({
      name: 'Acme Engineering',
      description: 'Core product workspace',
    });

    expect(createRes.status).toBe(201);
    expect(createRes.body.data.workspace).toMatchObject({
      name: 'Acme Engineering',
      description: 'Core product workspace',
      role: 'ADMIN',
      memberCount: 1,
    });

    const listRes = await admin.agent.get('/api/workspaces');
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.workspaces).toHaveLength(1);
    expect(listRes.body.data.workspaces[0].id).toBe(createRes.body.data.workspace.id);
  });

  it('denies access to non-members and restricts settings updates to ADMIN', async () => {
    const admin = await registerTestUser(server, {
      name: 'Alice Admin',
      email: 'alice@example.com',
    });
    const pm = await registerTestUser(server, {
      name: 'Paul PM',
      email: 'paul@example.com',
    });
    const outsider = await registerTestUser(server, {
      name: 'Oscar Outsider',
      email: 'oscar@example.com',
    });

    const wsRes = await admin.agent.post('/api/workspaces').send({
      name: 'Secret Workspace',
    });
    const workspaceId = wsRes.body.data.workspace.id as string;

    // Outsider cannot view workspace
    const outsiderGet = await outsider.agent.get(`/api/workspaces/${workspaceId}`);
    expect(outsiderGet.status).toBe(403);
    expect(outsiderGet.body.error.code).toBe('FORBIDDEN');

    // Admin adds PM as PROJECT_MANAGER
    const addPmRes = await admin.agent
      .post(`/api/workspaces/${workspaceId}/members`)
      .send({ email: 'paul@example.com', role: 'PROJECT_MANAGER' });
    expect(addPmRes.status).toBe(201);
    const pmMemberId = addPmRes.body.data.member.id as string;

    // PM can view workspace
    const pmGet = await pm.agent.get(`/api/workspaces/${workspaceId}`);
    expect(pmGet.status).toBe(200);

    // PM cannot update workspace settings
    const pmPatch = await pm.agent
      .patch(`/api/workspaces/${workspaceId}`)
      .send({ name: 'Hijacked Name' });
    expect(pmPatch.status).toBe(403);

    // PM cannot delete workspace
    const pmDelete = await pm.agent.delete(`/api/workspaces/${workspaceId}`);
    expect(pmDelete.status).toBe(403);

    // Admin can update workspace settings
    const adminPatch = await admin.agent
      .patch(`/api/workspaces/${workspaceId}`)
      .send({ name: 'Updated Workspace' });
    expect(adminPatch.status).toBe(200);
    expect(adminPatch.body.data.workspace.name).toBe('Updated Workspace');

    // Admin can change member role and remove member
    const rolePatch = await admin.agent
      .patch(`/api/workspaces/${workspaceId}/members/${pmMemberId}`)
      .send({ role: 'MEMBER' });
    expect(rolePatch.status).toBe(200);
    expect(rolePatch.body.data.member.role).toBe('MEMBER');

    const removeMember = await admin.agent.delete(
      `/api/workspaces/${workspaceId}/members/${pmMemberId}`,
    );
    expect(removeMember.status).toBe(200);

    // Removed member can no longer access workspace
    const pmGetAfterRemove = await pm.agent.get(`/api/workspaces/${workspaceId}`);
    expect(pmGetAfterRemove.status).toBe(403);
  });
});
