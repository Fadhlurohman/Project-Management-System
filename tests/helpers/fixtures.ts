import type http from 'node:http';
import request from 'supertest';

export type TestUserSession = {
  agent: ReturnType<typeof request.agent>;
  user: {
    id: string;
    name: string;
    email: string;
  };
};

/**
 * Register a new user through the real `/api/auth/register` endpoint and return
 * an authenticated Supertest agent with the session cookie persisted.
 */
export async function registerTestUser(
  server: http.Server,
  input: { name: string; email: string; password?: string },
): Promise<TestUserSession> {
  const agent = request.agent(server);
  const res = await agent
    .post('/api/auth/register')
    .send({
      name: input.name,
      email: input.email,
      password: input.password ?? 'Password123!',
    });

  if (res.status !== 201) {
    throw new Error(
      `Failed to register test user ${input.email}: ${res.status} ${JSON.stringify(res.body)}`,
    );
  }

  return {
    agent,
    user: res.body.data.user,
  };
}
