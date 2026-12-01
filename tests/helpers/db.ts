import { Client } from 'pg';
import { db } from '@/lib/prisma';

function getTestDatabaseUrl(): string {
  const url = process.env['TEST_DATABASE_URL'];
  if (!url) {
    throw new Error('TEST_DATABASE_URL must be set for test database operations.');
  }
  return url;
}

/**
 * Truncate all application tables in the test database so each test suite starts clean.
 */
export async function resetTestDatabase(): Promise<void> {
  const client = new Client({ connectionString: getTestDatabaseUrl() });
  await client.connect();
  try {
    await client.query(`
      TRUNCATE TABLE
        activity_logs,
        comments,
        tasks,
        project_members,
        projects,
        workspace_members,
        workspaces,
        users
      RESTART IDENTITY CASCADE;
    `);
  } finally {
    await client.end();
  }
}

/**
 * Gracefully close the Prisma runtime pool after test suites finish.
 */
export async function closeTestDatabase(): Promise<void> {
  const maybeCloseable = db as unknown as {
    close?: () => Promise<void>;
    disconnect?: () => Promise<void>;
  };
  if (typeof maybeCloseable.close === 'function') {
    await maybeCloseable.close();
  } else if (typeof maybeCloseable.disconnect === 'function') {
    await maybeCloseable.disconnect();
  }
}
