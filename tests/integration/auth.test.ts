import type http from 'node:http';
import request from 'supertest';
import { createTestApiServer } from '../helpers/api-server';
import { closeTestDatabase, resetTestDatabase } from '../helpers/db';

describe('API Integration: Authentication (/api/auth/*)', () => {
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

  it('registers a new user, sets session cookie, and omits passwordHash', async () => {
    const agent = request.agent(server);
    const res = await agent.post('/api/auth/register').send({
      name: 'Alice Admin',
      email: 'alice@example.com',
      password: 'Password123!',
    });

    expect(res.status).toBe(201);
    expect(res.body.data.user).toMatchObject({
      name: 'Alice Admin',
      email: 'alice@example.com',
    });
    expect(res.body.data.user.passwordHash).toBeUndefined();
    expect(res.headers['set-cookie']).toBeDefined();

    const meRes = await agent.get('/api/auth/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.email).toBe('alice@example.com');
  });

  it('rejects duplicate email registration with 409', async () => {
    await request(server).post('/api/auth/register').send({
      name: 'Alice One',
      email: 'alice@example.com',
      password: 'Password123!',
    });

    const dupRes = await request(server).post('/api/auth/register').send({
      name: 'Alice Two',
      email: 'ALICE@example.com',
      password: 'Password123!',
    });

    expect(dupRes.status).toBe(409);
    expect(dupRes.body.error.code).toBe('EMAIL_TAKEN');
  });

  it('rejects invalid registration payload with 400 validation error', async () => {
    const res = await request(server).post('/api/auth/register').send({
      name: 'A',
      email: 'bad-email',
      password: '123',
    });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details).toBeDefined();
  });

  it('logs in with valid credentials and rejects wrong password', async () => {
    await request(server).post('/api/auth/register').send({
      name: 'Bob Builder',
      email: 'bob@example.com',
      password: 'Password123!',
    });

    const wrongRes = await request(server).post('/api/auth/login').send({
      email: 'bob@example.com',
      password: 'WrongPassword!',
    });
    expect(wrongRes.status).toBe(401);
    expect(wrongRes.body.error.code).toBe('INVALID_CREDENTIALS');

    const agent = request.agent(server);
    const loginRes = await agent.post('/api/auth/login').send({
      email: 'bob@example.com',
      password: 'Password123!',
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.data.user.email).toBe('bob@example.com');
    expect(loginRes.body.data.user.passwordHash).toBeUndefined();
  });

  it('rejects unauthenticated requests to protected endpoints', async () => {
    const meRes = await request(server).get('/api/auth/me');
    expect(meRes.status).toBe(401);
    expect(meRes.body.error.code).toBe('UNAUTHORIZED');

    const wsRes = await request(server).get('/api/workspaces');
    expect(wsRes.status).toBe(401);
    expect(wsRes.body.error.code).toBe('UNAUTHORIZED');
  });

  it('updates profile, changes password, and clears session on logout', async () => {
    const agent = request.agent(server);
    await agent.post('/api/auth/register').send({
      name: 'Charlie',
      email: 'charlie@example.com',
      password: 'OldPassword123!',
    });

    const patchMe = await agent.patch('/api/auth/me').send({ name: 'Charlie Updated' });
    expect(patchMe.status).toBe(200);
    expect(patchMe.body.data.user.name).toBe('Charlie Updated');

    const wrongPwd = await agent.patch('/api/auth/password').send({
      currentPassword: 'WrongOldPassword!',
      newPassword: 'NewPassword123!',
    });
    expect(wrongPwd.status).toBe(400);

    const changePwd = await agent.patch('/api/auth/password').send({
      currentPassword: 'OldPassword123!',
      newPassword: 'NewPassword123!',
    });
    expect(changePwd.status).toBe(200);

    const logoutRes = await agent.post('/api/auth/logout');
    expect(logoutRes.status).toBe(200);

    const meAfterLogout = await agent.get('/api/auth/me');
    expect(meAfterLogout.status).toBe(401);

    const relogin = await request(server).post('/api/auth/login').send({
      email: 'charlie@example.com',
      password: 'NewPassword123!',
    });
    expect(relogin.status).toBe(200);
  });
});
