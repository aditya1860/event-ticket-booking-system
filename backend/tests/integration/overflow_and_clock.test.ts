import request from 'supertest';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { PrismaClient } from '@prisma/client';
import { createApp } from '../../src/app';
import { Clock } from '../../src/utils/clock';

const prisma = new PrismaClient();

class MutableClock implements Clock {
  constructor(private current: Date) {}
  now(): Date {
    return this.current;
  }
  setNow(d: Date): void {
    this.current = d;
  }
}

describe('Booking Total Overflow & Stale Transactional Clock', () => {
  const baseNow = new Date('2026-12-15T12:00:00.000Z');
  const clock = new MutableClock(baseNow);
  const app = createApp(prisma, clock);

  let userToken: string;
  let eventId: string;

  beforeEach(async () => {
    clock.setNow(baseNow);
    await prisma.booking.deleteMany();
    await prisma.event.deleteMany();
    await prisma.user.deleteMany();

    const passwordHash = await bcrypt.hash('Password123!', 10);
    const user = await prisma.user.create({
      data: { name: 'Overflow User', email: 'ovf@test.com', passwordHash, role: 'USER' },
    });

    const secret = process.env.JWT_SECRET ?? 'test-jwt-secret-key-at-least-32-chars-long';
    userToken = jwt.sign({ sub: user.id, role: 'USER', email: user.email }, secret, {
      algorithm: 'HS256',
      expiresIn: '1h',
    });

    const ev = await prisma.event.create({
      data: {
        eventCode: 'OVF-BIG',
        name: 'High Value Event',
        venue: 'Grand Arena',
        category: 'CONFERENCE',
        dateTime: new Date('2026-12-20T19:00:00.000Z'),
        ticketPrice: 10_000_000,
        seatsAvailable: 500,
      },
    });
    eventId = ev.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('persists booking totals exceeding PostgreSQL INT4 max (3,000,000,000) without overflow', async () => {
    const res = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 300 });

    expect(res.status).toBe(201);
    expect(res.body.booking.totalPrice).toBe(3_000_000_000);
  });

  it('evaluates Clock inside transaction after acquiring row lock (rejects if event starts while waiting)', async () => {
    let releaseLock!: () => void;
    const lockHeld = new Promise<void>((resolve) => {
      releaseLock = resolve;
    });
    let lockAcquired!: () => void;
    const waitForLock = new Promise<void>((resolve) => {
      lockAcquired = resolve;
    });

    // Hold row lock in separate transaction
    const lockTx = prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM events WHERE id = ${eventId} FOR UPDATE`;
      lockAcquired();
      await lockHeld;
    });

    await waitForLock;

    // Start booking while clock is before event start
    const bookingPromise = request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 1 });

    // Advance clock past event start while booking is blocked on row lock
    clock.setNow(new Date('2026-12-20T19:00:01.000Z'));
    releaseLock();

    const [res] = await Promise.all([bookingPromise, lockTx]);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('EVENT_ALREADY_STARTED');

    const ev = await prisma.event.findUnique({ where: { id: eventId } });
    expect(ev?.seatsAvailable).toBe(500);
  });
});
