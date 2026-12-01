import { config as loadEnv } from 'dotenv';

loadEnv({ path: '.env', quiet: true });

const testDatabaseUrl = process.env['TEST_DATABASE_URL'];
if (!testDatabaseUrl) {
  throw new Error(
    'TEST_DATABASE_URL is not set. Refusing to run tests without an isolated test database.',
  );
}

const devDatabaseUrl = process.env['DATABASE_URL'];
if (devDatabaseUrl && devDatabaseUrl === testDatabaseUrl) {
  throw new Error(
    'TEST_DATABASE_URL must be different from DATABASE_URL so tests never touch the development database.',
  );
}

process.env['DATABASE_URL'] = testDatabaseUrl;

if (!process.env['AUTH_SECRET'] || process.env['AUTH_SECRET'].length < 16) {
  process.env['AUTH_SECRET'] = 'taskora-test-secret-key-at-least-32-chars';
}
