import type http from 'node:http';
import { createTestApiServer } from '../helpers/api-server';
import { closeTestDatabase, resetTestDatabase } from '../helpers/db';
import { registerTestUser } from '../helpers/fixtures';

describe('API Integration: Tasks (/api/projects/:projectId/tasks & /api/tasks/*)', () => {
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

  it('enforces project membership for assignee, RBAC for status updates, and input validation', async () => {
    const admin = await registerTestUser(server, {
      name: 'Alice Admin',
      email: 'alice@example.com',
    });
    const pm = await registerTestUser(server, {
      name: 'Paul PM',
      email: 'paul@example.com',
    });
    const dev = await registerTestUser(server, {
      name: 'Dev Member',
      email: 'dev@example.com',
    });
    const nonProjectMember = await registerTestUser(server, {
      name: 'Other Member',
      email: 'other@example.com',
    });
    const outsider = await registerTestUser(server, {
      name: 'Oscar Outsider',
      email: 'oscar@example.com',
    });

    const wsRes = await admin.agent.post('/api/workspaces').send({ name: 'Eng Team' });
    const workspaceId = wsRes.body.data.workspace.id as string;

    await admin.agent
      .post(`/api/workspaces/${workspaceId}/members`)
      .send({ email: 'paul@example.com', role: 'PROJECT_MANAGER' });
    await admin.agent
      .post(`/api/workspaces/${workspaceId}/members`)
      .send({ email: 'dev@example.com', role: 'MEMBER' });
    await admin.agent
      .post(`/api/workspaces/${workspaceId}/members`)
      .send({ email: 'other@example.com', role: 'MEMBER' });

    const projRes = await pm.agent
      .post(`/api/workspaces/${workspaceId}/projects`)
      .send({ name: 'Backend API' });
    const projectId = projRes.body.data.project.id as string;

    await pm.agent.post(`/api/projects/${projectId}/members`).send({ userId: dev.user.id });

    // Assignee who is not a project member is rejected
    const invalidAssigneeRes = await pm.agent
      .post(`/api/projects/${projectId}/tasks`)
      .send({
        title: 'Assign to non-member',
        assigneeId: nonProjectMember.user.id,
      });
    expect(invalidAssigneeRes.status).toBe(400);

    // Invalid input is rejected
    const invalidInputRes = await pm.agent
      .post(`/api/projects/${projectId}/tasks`)
      .send({ title: 'X', priority: 'URGENT' });
    expect(invalidInputRes.status).toBe(400);
    expect(invalidInputRes.body.error.code).toBe('VALIDATION_ERROR');

    // Member cannot create task
    const memberCreateTask = await dev.agent
      .post(`/api/projects/${projectId}/tasks`)
      .send({ title: 'Member Task' });
    expect(memberCreateTask.status).toBe(403);

    // PM creates task assigned to dev
    const createTask = await pm.agent
      .post(`/api/projects/${projectId}/tasks`)
      .send({
        title: 'Implement auth tests',
        description: 'Cover register and login',
        priority: 'HIGH',
        assigneeId: dev.user.id,
        dueDate: '2026-08-15T00:00:00.000Z',
      });
    expect(createTask.status).toBe(201);
    const taskId = createTask.body.data.task.id as string;

    // Assignee (dev) can update status
    const devStatusPatch = await dev.agent
      .patch(`/api/tasks/${taskId}`)
      .send({ status: 'IN_PROGRESS' });
    expect(devStatusPatch.status).toBe(200);
    expect(devStatusPatch.body.data.task.status).toBe('IN_PROGRESS');

    // Assignee (dev) cannot change title or priority
    const devRestrictedPatch = await dev.agent
      .patch(`/api/tasks/${taskId}`)
      .send({ title: 'Renamed by Member' });
    expect(devRestrictedPatch.status).toBe(403);

    // Non-project-member and outsider cannot view or update task
    const nonMemberGet = await nonProjectMember.agent.get(`/api/tasks/${taskId}`);
    expect(nonMemberGet.status).toBe(403);

    const outsiderPatch = await outsider.agent
      .patch(`/api/tasks/${taskId}`)
      .send({ status: 'DONE' });
    expect(outsiderPatch.status).toBe(403);

    // Dev sees task in My Tasks (/api/tasks)
    const myTasks = await dev.agent.get('/api/tasks');
    expect(myTasks.status).toBe(200);
    expect(myTasks.body.data.tasks).toHaveLength(1);
    expect(myTasks.body.data.tasks[0].id).toBe(taskId);

    // Member cannot delete task; PM can
    const devDelete = await dev.agent.delete(`/api/tasks/${taskId}`);
    expect(devDelete.status).toBe(403);

    const pmDelete = await pm.agent.delete(`/api/tasks/${taskId}`);
    expect(pmDelete.status).toBe(200);
  });
});
