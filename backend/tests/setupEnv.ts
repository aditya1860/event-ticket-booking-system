import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../.env.test'), override: true });

export function assertTestDatabaseUrl(url: string | undefined): void {
  if (!url || (!url.includes('event_booking_test') && !url.includes(':5433/'))) {
    throw new Error(
      `Refusing to run destructive tests against non-test DATABASE_URL: ${url ?? 'undefined'}`,
    );
  }
}

assertTestDatabaseUrl(process.env.DATABASE_URL);
