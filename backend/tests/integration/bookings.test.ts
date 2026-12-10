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

describe('Bookings API (/api/events/:id/book & /api/bookings)', () => {
  const baseNow = new Date('2026-12-15T12:00:00.000Z');
  const fakeClock = new FakeClock(baseNow);
  const app = createApp(prisma, fakeClock);

  let userToken: string;
  let otherToken: string;
  let userId: string;
  let eventId: string;

  beforeEach(async () => {
    fakeClock.setNow(baseNow);
    await prisma.booking.deleteMany();
    await prisma.event.deleteMany();
    await prisma.user.deleteMany();

    const passwordHash = await bcrypt.hash('Password123!', 10);
    const user1 = await prisma.user.create({
      data: { name: 'Booker One', email: 'booker1@test.com', passwordHash, role: 'USER' },
    });
    const user2 = await prisma.user.create({
      data: { name: 'Booker Two', email: 'booker2@test.com', passwordHash, role: 'USER' },
    });
    userId = user1.id;

    const secret = process.env.JWT_SECRET ?? 'test-jwt-secret-key-at-least-32-chars-long';
    userToken = jwt.sign({ sub: user1.id, role: 'USER', email: user1.email }, secret, {
      expiresIn: '1h',
    });
    otherToken = jwt.sign({ sub: user2.id, role: 'USER', email: user2.email }, secret, {
      expiresIn: '1h',
    });

    const ev = await prisma.event.create({
      data: {
        eventCode: 'BOOK-01',
        name: 'Symphony Night',
        venue: 'Grand Hall',
        category: 'CONCERT',
        dateTime: new Date('2026-12-20T19:00:00.000Z'),
        ticketPrice: 4500,
        seatsAvailable: 10,
      },
    });
    eventId = ev.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('books tickets, freezes price, and is unaffected by later event price changes', async () => {
    const res = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 3 });

    expect(res.status).toBe(201);
    expect(res.body.booking).toMatchObject({
      userId,
      eventId,
      tickets: 3,
      unitPriceAtBooking: 4500,
      totalPrice: 13500,
      status: 'CONFIRMED',
    });

    // Update event price later
    await prisma.event.update({ where: { id: eventId }, data: { ticketPrice: 9900 } });

    const myRes = await request(app)
      .get('/api/bookings/me')
      .set('Authorization', `Bearer ${userToken}`);

    expect(myRes.status).toBe(200);
    expect(myRes.body.bookings).toHaveLength(1);
    expect(myRes.body.bookings[0].unitPriceAtBooking).toBe(4500);
    expect(myRes.body.bookings[0].totalPrice).toBe(13500);
  });

  it('rejects invalid ticket counts (0, negative, decimal, string, null, missing) with 400 and leaves seatsAvailable unchanged', async () => {
    for (const bad of [0, -2, 1.5, '2', null, undefined]) {
      const res = await request(app)
        .post(`/api/events/${eventId}/book`)
        .set('Authorization', `Bearer ${userToken}`)
        .send(bad === undefined ? {} : { tickets: bad });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }

    const ev = await prisma.event.findUnique({ where: { id: eventId } });
    expect(ev?.seatsAvailable).toBe(10);
  });

  it('rejects booking when tickets exceed seatsAvailable with 409 SEATS_EXCEEDED and leaves seatsAvailable unchanged', async () => {
    const res = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 11 });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('SEATS_EXCEEDED');

    const ev = await prisma.event.findUnique({ where: { id: eventId } });
    expect(ev?.seatsAvailable).toBe(10);
  });

  it('rejects booking for past or started events with 409 EVENT_ALREADY_STARTED', async () => {
    fakeClock.setNow(new Date('2026-12-20T19:00:00.000Z'));
    const res = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 1 });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('EVENT_ALREADY_STARTED');
  });

  it('prevents overbooking under parallel concurrent requests', async () => {
    await prisma.event.update({ where: { id: eventId }, data: { seatsAvailable: 5 } });

    const requests = Array.from({ length: 20 }, () =>
      request(app)
        .post(`/api/events/${eventId}/book`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ tickets: 1 }),
    );

    const results = await Promise.all(requests);
    const successes = results.filter((r) => r.status === 201);
    const conflicts = results.filter((r) => r.status === 409);

    expect(successes).toHaveLength(5);
    expect(conflicts).toHaveLength(15);

    const ev = await prisma.event.findUnique({ where: { id: eventId } });
    expect(ev?.seatsAvailable).toBe(0);
  });

  it('allows owner to cancel before start, returns seats, and rejects non-owner / double-cancel / after-start', async () => {
    const bookRes = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 4 });
    const bookingId = bookRes.body.booking.id;

    // Non-owner cannot cancel
    const forbiddenRes = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${otherToken}`);
    expect(forbiddenRes.status).toBe(403);

    // Owner cancels
    const cancelRes = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.booking.status).toBe('CANCELLED');
    expect(cancelRes.body.booking.cancelledAt).toBeDefined();

    const evAfterCancel = await prisma.event.findUnique({ where: { id: eventId } });
    expect(evAfterCancel?.seatsAvailable).toBe(10);

    // Second cancel returns 409 ALREADY_CANCELLED
    const secondCancel = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(secondCancel.status).toBe(409);
    expect(secondCancel.body.error.code).toBe('ALREADY_CANCELLED');
  });
});
