import express, { Express } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { PrismaClient } from '@prisma/client';
import { PrismaUserRepository } from './repositories/prismaUserRepository';
import { PrismaEventRepository } from './repositories/prismaEventRepository';
import { PrismaBookingRepository } from './repositories/prismaBookingRepository';
import { AuthService } from './services/authService';
import { EventService } from './services/eventService';
import { BookingService } from './services/bookingService';
import { AuthController } from './controllers/authController';
import { EventController } from './controllers/eventController';
import { BookingController } from './controllers/bookingController';
import { createAuthRouter } from './routes/authRoutes';
import { createEventRouter } from './routes/eventRoutes';
import { createBookingRouter } from './routes/bookingRoutes';
import { errorHandler } from './middleware/errorHandler';
import { Clock, SystemClock } from './utils/clock';

export function createApp(prismaClient?: PrismaClient, clock: Clock = new SystemClock()): Express {
  const prisma = prismaClient ?? new PrismaClient();
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: process.env.CORS_ORIGIN ?? 'http://localhost:5173',
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  const userRepo = new PrismaUserRepository(prisma);
  const eventRepo = new PrismaEventRepository(prisma);
  const bookingRepo = new PrismaBookingRepository(prisma);

  const authService = new AuthService(userRepo);
  const eventService = new EventService(eventRepo, clock);
  const bookingService = new BookingService(bookingRepo, clock);

  const authController = new AuthController(authService);
  const eventController = new EventController(eventService);
  const bookingController = new BookingController(bookingService);

  app.use('/api/auth', createAuthRouter(authController));
  app.use('/api/events', createEventRouter(eventController, bookingController));
  app.use('/api/bookings', createBookingRouter(bookingController));

  app.use(errorHandler);
  return app;
}
