import request from 'supertest';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { PrismaClient } from '@prisma/client';
import { createApp } from '../../src/app';

const prisma = new PrismaClient();
const app = createApp(prisma);

describe('Event Deletion Policy & Numeric Validation', () => {
  let adminToken: string;
  let userToken: string;

  beforeEach(async () => {
    await prisma.booking.deleteMany();
    await prisma.event.deleteMany();
    await prisma.user.deleteMany();

    const passwordHash = await bcrypt.hash('Password123!', 10);
    const admin = await prisma.user.create({
      data: { name: 'Admin', email: 'admin@val.com', passwordHash, role: 'ADMIN' },
    });
    const user = await prisma.user.create({
      data: { name: 'User', email: 'user@val.com', passwordHash, role: 'USER' },
    });

    const secret = process.env.JWT_SECRET ?? 'test-jwt-secret-key-at-least-32-chars-long';
    adminToken = jwt.sign({ sub: admin.id, role: 'ADMIN', email: admin.email }, secret, {
      algorithm: 'HS256',
      expiresIn: '1h',
    });
    userToken = jwt.sign({ sub: user.id, role: 'USER', email: user.email }, secret, {
      algorithm: 'HS256',
      expiresIn: '1h',
    });
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('returns 409 EVENT_HAS_BOOKINGS when deleting an event with cancelled bookings', async () => {
    const ev = await prisma.event.create({
      data: {
        eventCode: 'CANC-DEL',
        name: 'Cancelled History Event',
        venue: 'Hall',
        category: 'CONCERT',
        dateTime: new Date(Date.now() + 86400_000),
        ticketPrice: 2000,
        seatsAvailable: 10,
      },
    });

    const bookRes = await request(app)
      .post(`/api/events/${ev.id}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 2 });
    expect(bookRes.status).toBe(201);

    await request(app)
      .post(`/api/bookings/${bookRes.body.booking.id}/cancel`)
      .set('Authorization', `Bearer ${userToken}`);

    const delRes = await request(app)
      .delete(`/api/events/${ev.id}`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(delRes.status).toBe(409);
    expect(delRes.body.error.code).toBe('EVENT_HAS_BOOKINGS');
  });

  it('deletes an event with no bookings (204) and returns 404 for nonexistent event', async () => {
    const ev = await prisma.event.create({
      data: {
        eventCode: 'NO-BOOK',
        name: 'Empty Event',
        venue: 'Hall',
        category: 'THEATRE',
        dateTime: new Date(Date.now() + 86400_000),
        ticketPrice: 2000,
        seatsAvailable: 10,
      },
    });

    const delRes = await request(app)
      .delete(`/api/events/${ev.id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delRes.status).toBe(204);

    const missingRes = await request(app)
      .delete(`/api/events/${ev.id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(missingRes.status).toBe(404);
  });

  it('rejects oversized ticketPrice, seatsAvailable, and add-seats overflow with 400', async () => {
    const future = new Date(Date.now() + 86400_000).toISOString();

    const overPrice = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'BIG-1',
        name: 'Big Price',
        venue: 'Hall',
        category: 'CONCERT',
        dateTime: future,
        ticketPrice: 100_000_000,
        seatsAvailable: 10,
      });
    expect(overPrice.status).toBe(400);

    const ev = await prisma.event.create({
      data: {
        eventCode: 'OVF-1',
        name: 'Overflow Test',
        venue: 'Hall',
        category: 'SPORTS',
        dateTime: new Date(Date.now() + 86400_000),
        ticketPrice: 1000,
        seatsAvailable: 999_995,
      },
    });

    const addOverflow = await request(app)
      .post(`/api/events/${ev.id}/add-seats`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ seats: 10 });
    expect(addOverflow.status).toBe(400);
  });

  it('rejects PUT seatsAvailable when seatsAvailable + confirmedTickets exceeds MAX_SEATS (1,000,000)', async () => {
    const ev = await prisma.event.create({
      data: {
        eventCode: 'CAP-BYPASS',
        name: 'Capacity Bypass Test',
        venue: 'Hall',
        category: 'CONCERT',
        dateTime: new Date(Date.now() + 86400_000),
        ticketPrice: 1000,
        seatsAvailable: 200,
      },
    });

    const bookRes = await request(app)
      .post(`/api/events/${ev.id}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 100 });
    expect(bookRes.status).toBe(201);

    const putRes = await request(app)
      .put(`/api/events/${ev.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ seatsAvailable: 1_000_000 });
    expect(putRes.status).toBe(400);

    const unchanged = await prisma.event.findUnique({ where: { id: ev.id } });
    expect(unchanged?.seatsAvailable).toBe(100);
  });

  it('rejects stale explicit seatsAvailable update with 409 STALE_INVENTORY when another user booked tickets', async () => {
    const ev = await prisma.event.create({
      data: {
        eventCode: 'STALE-INV',
        name: 'Stale Inventory Test',
        venue: 'Hall',
        category: 'CONCERT',
        dateTime: new Date(Date.now() + 86400_000),
        ticketPrice: 1000,
        seatsAvailable: 50,
      },
    });

    // Another user books 10 tickets -> seatsAvailable becomes 40
    const bookRes = await request(app)
      .post(`/api/events/${ev.id}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 10 });
    expect(bookRes.status).toBe(201);

    // Admin submits explicit seatsAvailable=60 expecting stale 50
    const stalePut = await request(app)
      .put(`/api/events/${ev.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ seatsAvailable: 60, expectedSeatsAvailable: 50 });
    expect(stalePut.status).toBe(409);
    expect(stalePut.body.error.code).toBe('STALE_INVENTORY');

    const unchanged = await prisma.event.findUnique({ where: { id: ev.id } });
    expect(unchanged?.seatsAvailable).toBe(40);
  });
});
