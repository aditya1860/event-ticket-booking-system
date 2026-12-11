import request from 'supertest';
import jwt from 'jsonwebtoken';
import { PrismaClient } from '@prisma/client';
import { createApp } from '../../src/app';
import { validateEnv } from '../../src/config/env';

const prisma = new PrismaClient();
const app = createApp(prisma);

describe('Security & Authorization Hardening', () => {
  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('returns 400 INVALID_JSON for malformed JSON request bodies', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email": "bad"');

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_JSON');
  });

  it('rejects expired JWT tokens with 401', async () => {
    const secret = process.env.JWT_SECRET ?? 'test-jwt-secret-key-at-least-32-chars-long';
    const expired = jwt.sign({ sub: 'u-1', role: 'USER', email: 'a@b.com' }, secret, {
      algorithm: 'HS256',
      expiresIn: '-10s',
    });

    const res = await request(app)
      .get('/api/events')
      .set('Authorization', `Bearer ${expired}`);
    expect(res.status).toBe(401);
  });

  it('rejects JWT tokens with missing required claims (sub or role) with 401', async () => {
    const secret = process.env.JWT_SECRET ?? 'test-jwt-secret-key-at-least-32-chars-long';
    const missingRole = jwt.sign({ sub: 'u-1', email: 'a@b.com' }, secret, {
      algorithm: 'HS256',
      expiresIn: '1h',
    });

    const res = await request(app)
      .get('/api/events')
      .set('Authorization', `Bearer ${missingRole}`);
    expect(res.status).toBe(401);
  });

  it('rejects passwords exceeding 72 bytes to prevent bcrypt truncation', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Long Pass',
      email: 'longpass@example.com',
      password: 'a'.repeat(73),
    });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('validateEnv rejects missing, short, or placeholder JWT_SECRET', () => {
    expect(() => validateEnv({ NODE_ENV: 'production', DATABASE_URL: 'postgres://x' })).toThrow();
    expect(() =>
      validateEnv({
        NODE_ENV: 'production',
        DATABASE_URL: 'postgres://x',
        JWT_SECRET: 'short',
      }),
    ).toThrow();
    expect(() =>
      validateEnv({
        NODE_ENV: 'production',
        DATABASE_URL: 'postgres://x',
        JWT_SECRET: 'replace-with-a-strong-random-secret',
      }),
    ).toThrow();
  });
});
