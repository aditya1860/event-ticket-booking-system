import request from 'supertest';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { PrismaClient } from '@prisma/client';
import { createApp } from '../../src/app';

const prisma = new PrismaClient();
const app = createApp();

describe('Events API (/api/events)', () => {
  let adminToken: string;
  let userToken: string;
  let userId: string;

  beforeEach(async () => {
    await prisma.booking.deleteMany();
    await prisma.event.deleteMany();
    await prisma.user.deleteMany();

    const passwordHash = await bcrypt.hash('Password123!', 10);
    const admin = await prisma.user.create({
      data: { name: 'Admin', email: 'admin@test.com', passwordHash, role: 'ADMIN' },
    });
    const user = await prisma.user.create({
      data: { name: 'User', email: 'user@test.com', passwordHash, role: 'USER' },
    });
    userId = user.id;

    const secret = process.env.JWT_SECRET ?? 'test-jwt-secret-key-at-least-32-chars-long';
    adminToken = jwt.sign({ sub: admin.id, role: 'ADMIN', email: admin.email }, secret, {
      expiresIn: '1h',
    });
    userToken = jwt.sign({ sub: user.id, role: 'USER', email: user.email }, secret, {
      expiresIn: '1h',
    });
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  describe('Authz matrix', () => {
    it('returns 401 when no token is provided on protected event routes', async () => {
      expect((await request(app).get('/api/events')).status).toBe(401);
      expect((await request(app).get('/api/events/search')).status).toBe(401);
      expect((await request(app).post('/api/events').send({})).status).toBe(401);
      expect((await request(app).put('/api/events/123').send({})).status).toBe(401);
      expect((await request(app).delete('/api/events/123')).status).toBe(401);
      expect((await request(app).post('/api/events/123/add-seats').send({ seats: 5 })).status).toBe(
        401,
      );
    });

    it('returns 401 when token is invalid', async () => {
      const res = await request(app)
        .get('/api/events')
        .set('Authorization', 'Bearer invalid.token.here');
      expect(res.status).toBe(401);
    });

    it('returns 403 for USER on admin-only event routes', async () => {
      expect(
        (
          await request(app)
            .post('/api/events')
            .set('Authorization', `Bearer ${userToken}`)
            .send({})
        ).status,
      ).toBe(403);
      expect(
        (
          await request(app)
            .put('/api/events/123')
            .set('Authorization', `Bearer ${userToken}`)
            .send({})
        ).status,
      ).toBe(403);
      expect(
        (
          await request(app)
            .delete('/api/events/123')
            .set('Authorization', `Bearer ${userToken}`)
        ).status,
      ).toBe(403);
      expect(
        (
          await request(app)
            .post('/api/events/123/add-seats')
            .set('Authorization', `Bearer ${userToken}`)
            .send({ seats: 5 })
        ).status,
      ).toBe(403);
    });
  });

  describe('POST /api/events', () => {
    it('creates an event and normalizes eventCode (trim + uppercase)', async () => {
      const futureDate = new Date(Date.now() + 86400_000).toISOString();
      const res = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          eventCode: '  rock-2026  ',
          name: 'Rock Fest',
          venue: 'Main Arena',
          category: 'CONCERT',
          dateTime: futureDate,
          ticketPrice: 5000,
          seatsAvailable: 100,
        });

      expect(res.status).toBe(201);
      expect(res.body.event.eventCode).toBe('ROCK-2026');
      expect(res.body.event.ticketPrice).toBe(5000);
      expect(res.body.event.seatsAvailable).toBe(100);
    });

    it('rejects duplicate eventCode (after normalization) with 409 EVENT_CODE_EXISTS', async () => {
      const futureDate = new Date(Date.now() + 86400_000).toISOString();
      await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          eventCode: 'CONF-01',
          name: 'Tech Conf',
          venue: 'Hall A',
          category: 'CONFERENCE',
          dateTime: futureDate,
          ticketPrice: 12000,
          seatsAvailable: 50,
        });

      const dupRes = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          eventCode: '  conf-01 ',
          name: 'Another Conf',
          venue: 'Hall B',
          category: 'CONFERENCE',
          dateTime: futureDate,
          ticketPrice: 10000,
          seatsAvailable: 30,
        });

      expect(dupRes.status).toBe(409);
      expect(dupRes.body.error.code).toBe('EVENT_CODE_EXISTS');
    });
  });

  describe('GET /api/events & GET /api/events/search', () => {
    it('lists only upcoming events sorted by dateTime ascending with pagination', async () => {
      const past = new Date(Date.now() - 86400_000);
      const soon = new Date(Date.now() + 86400_000);
      const later = new Date(Date.now() + 2 * 86400_000);

      await prisma.event.createMany({
        data: [
          {
            eventCode: 'PAST-1',
            name: 'Past Event',
            venue: 'Old Hall',
            category: 'THEATRE',
            dateTime: past,
            ticketPrice: 2000,
            seatsAvailable: 10,
          },
          {
            eventCode: 'LATER-1',
            name: 'Later Event',
            venue: 'Big Stadium',
            category: 'SPORTS',
            dateTime: later,
            ticketPrice: 4000,
            seatsAvailable: 20,
          },
          {
            eventCode: 'SOON-1',
            name: 'Soon Event',
            venue: 'City Club',
            category: 'CONCERT',
            dateTime: soon,
            ticketPrice: 3000,
            seatsAvailable: 15,
          },
        ],
      });

      const res = await request(app)
        .get('/api/events?page=1&limit=10')
        .set('Authorization', `Bearer ${userToken}`);

      expect(res.status).toBe(200);
      expect(res.body.events).toHaveLength(2);
      expect(res.body.events[0].eventCode).toBe('SOON-1');
      expect(res.body.events[1].eventCode).toBe('LATER-1');
      expect(res.body.pagination.total).toBe(2);
    });

    it('filters events by q, category, and price range, and rejects minPrice > maxPrice', async () => {
      const soon = new Date(Date.now() + 86400_000);
      await prisma.event.createMany({
        data: [
          {
            eventCode: 'JAZZ-1',
            name: 'Midnight Jazz',
            venue: 'Blue Note',
            category: 'CONCERT',
            dateTime: soon,
            ticketPrice: 2500,
            seatsAvailable: 40,
          },
          {
            eventCode: 'TECH-1',
            name: 'JS Summit',
            venue: 'Convention Center',
            category: 'CONFERENCE',
            dateTime: soon,
            ticketPrice: 9000,
            seatsAvailable: 100,
          },
        ],
      });

      const res = await request(app)
        .get('/api/events/search?q=jazz&category=CONCERT&minPrice=2000&maxPrice=3000')
        .set('Authorization', `Bearer ${userToken}`);

      expect(res.status).toBe(200);
      expect(res.body.events).toHaveLength(1);
      expect(res.body.events[0].eventCode).toBe('JAZZ-1');

      const badRes = await request(app)
        .get('/api/events/search?minPrice=5000&maxPrice=1000')
        .set('Authorization', `Bearer ${userToken}`);
      expect(badRes.status).toBe(400);
      expect(badRes.body.error.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('PUT, DELETE, and add-seats', () => {
    it('updates an event, adds seats, and blocks delete when confirmed bookings exist', async () => {
      const soon = new Date(Date.now() + 86400_000);
      const ev = await prisma.event.create({
        data: {
          eventCode: 'UPD-1',
          name: 'Original',
          venue: 'Venue 1',
          category: 'THEATRE',
          dateTime: soon,
          ticketPrice: 3000,
          seatsAvailable: 10,
        },
      });

      const updRes = await request(app)
        .put(`/api/events/${ev.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Updated Show', seatsAvailable: 15 });
      expect(updRes.status).toBe(200);
      expect(updRes.body.event.name).toBe('Updated Show');
      expect(updRes.body.event.seatsAvailable).toBe(15);

      const addSeatsRes = await request(app)
        .post(`/api/events/${ev.id}/add-seats`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ seats: 5 });
      expect(addSeatsRes.status).toBe(200);
      expect(addSeatsRes.body.event.seatsAvailable).toBe(20);

      await prisma.booking.create({
        data: {
          userId,
          eventId: ev.id,
          tickets: 1,
          unitPriceAtBooking: 3000,
          totalPrice: 3000,
          status: 'CONFIRMED',
        },
      });

      const delConflict = await request(app)
        .delete(`/api/events/${ev.id}`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(delConflict.status).toBe(409);
      expect(delConflict.body.error.code).toBe('EVENT_HAS_BOOKINGS');
    });
  });
});
