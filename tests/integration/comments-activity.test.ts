import type http from 'node:http';
import { createTestApiServer } from '../helpers/api-server';
import { closeTestDatabase, resetTestDatabase } from '../helpers/db';
import { registerTestUser } from '../helpers/fixtures';

describe('API Integration: Comments, Activity Log, and Dashboard', () => {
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

  it('supports comments, records activity logs, serves dashboard summary, and blocks cross-workspace access', async () => {
    const admin = await registerTestUser(server, {
      name: 'Alice Admin',
      email: 'alice@example.com',
    });
    const member = await registerTestUser(server, {
      name: 'Bob Member',
      email: 'bob@example.com',
    });
    const outsider = await registerTestUser(server, {
      name: 'Oscar Outsider',
      email: 'oscar@example.com',
    });

    const wsRes = await admin.agent.post('/api/workspaces').send({ name: 'Alpha WS' });
    const workspaceId = wsRes.body.data.workspace.id as string;

    await admin.agent
      .post(`/api/workspaces/${workspaceId}/members`)
      .send({ email: 'bob@example.com', role: 'MEMBER' });

    const projRes = await admin.agent
      .post(`/api/workspaces/${workspaceId}/projects`)
      .send({ name: 'Alpha Project', status: 'IN_PROGRESS' });
    const projectId = projRes.body.data.project.id as string;

    await admin.agent
      .post(`/api/projects/${projectId}/members`)
      .send({ userId: member.user.id });

    const taskRes = await admin.agent
      .post(`/api/projects/${projectId}/tasks`)
      .send({ title: 'Write QA tests', assigneeId: member.user.id });
    const taskId = taskRes.body.data.task.id as string;

    // Member updates status -> should log TASK_STATUS_CHANGED
    await member.agent.patch(`/api/tasks/${taskId}`).send({ status: 'REVIEW' });

    // Invalid empty comment is rejected
    const badComment = await member.agent
      .post(`/api/tasks/${taskId}/comments`)
      .send({ content: '   ' });
    expect(badComment.status).toBe(400);
    expect(badComment.body.error.code).toBe('VALIDATION_ERROR');

    // Valid comment succeeds
    const goodComment = await member.agent
      .post(`/api/tasks/${taskId}/comments`)
      .send({ content: 'Ready for review!' });
    expect(goodComment.status).toBe(201);
    const commentId = goodComment.body.data.comment.id as string;

    // List comments
    const listComments = await admin.agent.get(`/api/tasks/${taskId}/comments`);
    expect(listComments.status).toBe(200);
    expect(listComments.body.data.comments).toHaveLength(1);
    expect(listComments.body.data.comments[0].content).toBe('Ready for review!');

    // Outsider cannot read or post comments
    const outsiderComment = await outsider.agent
      .post(`/api/tasks/${taskId}/comments`)
      .send({ content: 'Sneaky comment' });
    expect(outsiderComment.status).toBe(403);

    // Activity logs record workspace, project, task, status change, and comment actions
    const activitiesRes = await admin.agent.get(`/api/workspaces/${workspaceId}/activities`);
    expect(activitiesRes.status).toBe(200);
    const actions = (activitiesRes.body.data.activities as Array<{ action: string }>).map(
      (a) => a.action,
    );
    expect(actions).toContain('WORKSPACE_CREATED');
    expect(actions).toContain('PROJECT_CREATED');
    expect(actions).toContain('TASK_CREATED');
    expect(actions).toContain('TASK_STATUS_CHANGED');
    expect(actions).toContain('COMMENT_ADDED');

    // Outsider cannot read activities or dashboard of another workspace
    const outsiderActivities = await outsider.agent.get(
      `/api/workspaces/${workspaceId}/activities`,
    );
    expect(outsiderActivities.status).toBe(403);

    const outsiderDashboard = await outsider.agent.get(
      `/api/workspaces/${workspaceId}/dashboard`,
    );
    expect(outsiderDashboard.status).toBe(403);

    // Member can read dashboard summary
    const dashboardRes = await member.agent.get(`/api/workspaces/${workspaceId}/dashboard`);
    expect(dashboardRes.status).toBe(200);
    expect(dashboardRes.body.data.stats.totalProjects).toBe(1);
    expect(dashboardRes.body.data.stats.inProgressProjects).toBe(1);
    expect(dashboardRes.body.data.stats.myTasksCount).toBe(1);
    expect(dashboardRes.body.data.tasksByStatus.REVIEW).toBe(1);

    // Author can delete their own comment
    const deleteComment = await member.agent.delete(`/api/comments/${commentId}`);
    expect(deleteComment.status).toBe(200);
  });
});
