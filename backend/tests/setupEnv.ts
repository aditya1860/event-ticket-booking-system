import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../.env.test'), override: true });

const APPROVED_TEST_DB_NAME = 'event_booking_test';

export function assertTestDatabaseUrl(url: string | undefined): void {
  if (!url) {
    throw new Error('Refusing to run tests: DATABASE_URL is undefined');
  }

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error('Refusing to run tests: DATABASE_URL is not a valid URL');
  }

  const dbName = parsed.pathname.replace(/^\//, '');
  if (dbName !== APPROVED_TEST_DB_NAME) {
    throw new Error(
      `Refusing to run destructive tests against non-test database "${dbName || '(none)'}"`,
    );
  }
}

assertTestDatabaseUrl(process.env.DATABASE_URL);
