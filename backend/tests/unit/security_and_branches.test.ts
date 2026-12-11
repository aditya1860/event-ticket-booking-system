import { Request, Response } from 'express';
import { validateEnv } from '../../src/config/env';
import { errorHandler } from '../../src/middleware/errorHandler';
import { ValidationError } from '../../src/errors/AppError';
import { assertTestDatabaseUrl } from '../setupEnv';

describe('Unit tests: env validation & errorHandler branches', () => {
  it('validateEnv rejects non-postgres DATABASE_URL and invalid JWT_EXPIRES_IN', () => {
    expect(() =>
      validateEnv({
        DATABASE_URL: 'mysql://localhost/db',
        JWT_SECRET: 'a'.repeat(32),
      }),
    ).toThrow();

    expect(() =>
      validateEnv({
        DATABASE_URL: 'postgresql://localhost/db',
        JWT_SECRET: 'a'.repeat(32),
        JWT_EXPIRES_IN: 'forever',
      }),
    ).toThrow();
  });

  it('errorHandler maps entity.too.large to 413, AppError with details, and unknown errors to 500', () => {
    const makeRes = () => {
      const json = jest.fn();
      const status = jest.fn().mockReturnValue({ json });
      return { status, json } as unknown as Response & { status: jest.Mock; json: jest.Mock };
    };

    const res413 = makeRes();
    errorHandler({ type: 'entity.too.large' }, {} as Request, res413, jest.fn());
    expect(res413.status).toHaveBeenCalledWith(413);

    const resDetails = makeRes();
    errorHandler(
      new ValidationError('Bad', [{ field: 'name', message: 'Required' }]),
      {} as Request,
      resDetails,
      jest.fn(),
    );
    expect(resDetails.status).toHaveBeenCalledWith(400);

    const res500 = makeRes();
    errorHandler(new Error('boom'), {} as Request, res500, jest.fn());
    expect(res500.status).toHaveBeenCalledWith(500);
  });
});

  it('assertTestDatabaseUrl validates exact test database name without leaking credentials', () => {
    expect(() =>
      assertTestDatabaseUrl('postgresql://postgres:secret_pass@localhost:5433/event_booking'),
    ).toThrow(/non-test database "event_booking"/);

    try {
      assertTestDatabaseUrl('postgresql://postgres:secret_pass@localhost:5433/event_booking_test_extra');
    } catch (err) {
      expect((err as Error).message).not.toContain('secret_pass');
    }

    expect(() =>
      assertTestDatabaseUrl('postgresql://postgres:secret_pass@localhost:5433/event_booking_test'),
    ).not.toThrow();
  });
