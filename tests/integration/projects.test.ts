import type http from 'node:http';
import { createTestApiServer } from '../helpers/api-server';
import { closeTestDatabase, resetTestDatabase } from '../helpers/db';
import { registerTestUser } from '../helpers/fixtures';

describe('API Integration: Projects & Project Members (/api/projects/*)', () => {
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

  it('allows PROJECT_MANAGER to create project and blocks MEMBER from creating', async () => {
    const admin = await registerTestUser(server, {
      name: 'Alice Admin',
      email: 'alice@example.com',
    });
    const pm = await registerTestUser(server, {
      name: 'Paul PM',
      email: 'paul@example.com',
    });
    const member = await registerTestUser(server, {
      name: 'Mia Member',
      email: 'mia@example.com',
    });
    const outsider = await registerTestUser(server, {
      name: 'Oscar Outsider',
      email: 'oscar@example.com',
    });

    const wsRes = await admin.agent.post('/api/workspaces').send({ name: 'Product Hub' });
    const workspaceId = wsRes.body.data.workspace.id as string;

    await admin.agent
      .post(`/api/workspaces/${workspaceId}/members`)
      .send({ email: 'paul@example.com', role: 'PROJECT_MANAGER' });
    await admin.agent
      .post(`/api/workspaces/${workspaceId}/members`)
      .send({ email: 'mia@example.com', role: 'MEMBER' });

    // Member cannot create project
    const memberCreate = await member.agent
      .post(`/api/workspaces/${workspaceId}/projects`)
      .send({ name: 'Unauthorized Project' });
    expect(memberCreate.status).toBe(403);

    // PM can create project
    const pmCreate = await pm.agent
      .post(`/api/workspaces/${workspaceId}/projects`)
      .send({
        name: 'Taskora Launch',
        description: 'MVP delivery',
        status: 'IN_PROGRESS',
        startDate: '2026-06-01T00:00:00.000Z',
        dueDate: '2026-06-30T00:00:00.000Z',
      });
    expect(pmCreate.status).toBe(201);
    const projectId = pmCreate.body.data.project.id as string;

    // Member who is not yet a ProjectMember cannot access project details
    const memberBeforeAdd = await member.agent.get(`/api/projects/${projectId}`);
    expect(memberBeforeAdd.status).toBe(403);

    // PM adds member to project
    const addProjectMember = await pm.agent
      .post(`/api/projects/${projectId}/members`)
      .send({ userId: member.user.id });
    expect(addProjectMember.status).toBe(201);
    const projectMemberId = addProjectMember.body.data.member.id as string;

    // Project member can now view project details
    const memberAfterAdd = await member.agent.get(`/api/projects/${projectId}`);
    expect(memberAfterAdd.status).toBe(200);
    expect(memberAfterAdd.body.data.project.name).toBe('Taskora Launch');

    // Outsider outside workspace cannot access project
    const outsiderGet = await outsider.agent.get(`/api/projects/${projectId}`);
    expect(outsiderGet.status).toBe(403);

    // Member cannot update or delete project
    const memberPatch = await member.agent
      .patch(`/api/projects/${projectId}`)
      .send({ status: 'COMPLETED' });
    expect(memberPatch.status).toBe(403);

    // PM can update project and remove member
    const pmPatch = await pm.agent
      .patch(`/api/projects/${projectId}`)
      .send({ status: 'COMPLETED' });
    expect(pmPatch.status).toBe(200);
    expect(pmPatch.body.data.project.status).toBe('COMPLETED');

    const removeMember = await pm.agent.delete(
      `/api/projects/${projectId}/members/${projectMemberId}`,
    );
    expect(removeMember.status).toBe(200);
  });

  it('rejects invalid project dates where dueDate is before startDate', async () => {
    const admin = await registerTestUser(server, {
      name: 'Alice Admin',
      email: 'alice@example.com',
    });
    const wsRes = await admin.agent.post('/api/workspaces').send({ name: 'Date Check WS' });
    const workspaceId = wsRes.body.data.workspace.id as string;

    const badProject = await admin.agent
      .post(`/api/workspaces/${workspaceId}/projects`)
      .send({
        name: 'Bad Dates',
        startDate: '2026-07-10T00:00:00.000Z',
        dueDate: '2026-07-01T00:00:00.000Z',
      });
    expect(badProject.status).toBe(400);
    expect(badProject.body.error.code).toBe('VALIDATION_ERROR');
  });
});
