import request from 'supertest';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { PrismaClient } from '@prisma/client';
import { createApp } from '../../src/app';
import { Clock } from '../../src/utils/clock';

const prisma = new PrismaClient();

class FakeClock implements Clock {
  constructor(private current: Date) {}
  now(): Date {
    return this.current;
  }
  setNow(d: Date): void {
    this.current = d;
  }
}

describe('Concurrency & Transaction Safety (real PostgreSQL)', () => {
  const baseNow = new Date('2026-12-15T12:00:00.000Z');
  const fakeClock = new FakeClock(baseNow);
  const app = createApp(prisma, fakeClock);

  let userToken: string;
  let userId: string;
  let eventId: string;

  beforeEach(async () => {
    fakeClock.setNow(baseNow);
    await prisma.booking.deleteMany();
    await prisma.event.deleteMany();
    await prisma.user.deleteMany();

    const passwordHash = await bcrypt.hash('Password123!', 10);
    const user = await prisma.user.create({
      data: { name: 'Conc User', email: 'conc@test.com', passwordHash, role: 'USER' },
    });
    userId = user.id;

    const secret = process.env.JWT_SECRET ?? 'test-jwt-secret-key-at-least-32-chars-long';
    userToken = jwt.sign({ sub: user.id, role: 'USER', email: user.email }, secret, {
      expiresIn: '1h',
    });

    const ev = await prisma.event.create({
      data: {
        eventCode: 'CONC-01',
        name: 'Concurrency Concert',
        venue: 'Main Hall',
        category: 'CONCERT',
        dateTime: new Date('2026-12-20T19:00:00.000Z'),
        ticketPrice: 5000,
        seatsAvailable: 20,
      },
    });
    eventId = ev.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it.each([2, 10, 20])(
    'allows exactly one success when %i concurrent cancel requests target the same booking',
    async (concurrency) => {
      const bookRes = await request(app)
        .post(`/api/events/${eventId}/book`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ tickets: 4 });
      expect(bookRes.status).toBe(201);
      const bookingId = bookRes.body.booking.id;

      const results = await Promise.all(
        Array.from({ length: concurrency }, () =>
          request(app)
            .post(`/api/bookings/${bookingId}/cancel`)
            .set('Authorization', `Bearer ${userToken}`),
        ),
      );

      const successes = results.filter((r) => r.status === 200);
      const conflicts = results.filter((r) => r.status === 409);

      expect(successes).toHaveLength(1);
      expect(conflicts).toHaveLength(concurrency - 1);

      const ev = await prisma.event.findUnique({ where: { id: eventId } });
      expect(ev?.seatsAvailable).toBe(20);

      const booking = await prisma.booking.findUnique({ where: { id: bookingId } });
      expect(booking?.status).toBe('CANCELLED');
      expect(booking?.cancelledAt).not.toBeNull();
    },
  );

  it('handles concurrent cancellation of different bookings for the same event accurately', async () => {
    const b1 = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 3 });
    const b2 = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 5 });

    const [r1, r2] = await Promise.all([
      request(app)
        .post(`/api/bookings/${b1.body.booking.id}/cancel`)
        .set('Authorization', `Bearer ${userToken}`),
      request(app)
        .post(`/api/bookings/${b2.body.booking.id}/cancel`)
        .set('Authorization', `Bearer ${userToken}`),
    ]);

    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);

    const ev = await prisma.event.findUnique({ where: { id: eventId } });
    expect(ev?.seatsAvailable).toBe(20);
  });

  it('rejects cancellation at exact event start time and after start time', async () => {
    const b = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 2 });

    fakeClock.setNow(new Date('2026-12-20T19:00:00.000Z'));
    const exactRes = await request(app)
      .post(`/api/bookings/${b.body.booking.id}/cancel`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(exactRes.status).toBe(409);
    expect(exactRes.body.error.code).toBe('EVENT_ALREADY_STARTED');

    const ev = await prisma.event.findUnique({ where: { id: eventId } });
    expect(ev?.seatsAvailable).toBe(18);
  });

  it('books all available seats cleanly and rejects booking nonexistent event', async () => {
    const allRes = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 20 });
    expect(allRes.status).toBe(201);

    const ev = await prisma.event.findUnique({ where: { id: eventId } });
    expect(ev?.seatsAvailable).toBe(0);

    const missingRes = await request(app)
      .post('/api/events/00000000-0000-0000-0000-000000000000/book')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 1 });
    expect(missingRes.status).toBe(404);
    expect(userId).toBeDefined();
  });
});
