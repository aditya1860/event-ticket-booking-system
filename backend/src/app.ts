import express, { Express } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { PrismaClient } from '@prisma/client';
import { PrismaUserRepository } from './repositories/prismaUserRepository';
import { PrismaEventRepository } from './repositories/prismaEventRepository';
import { AuthService } from './services/authService';
import { EventService } from './services/eventService';
import { AuthController } from './controllers/authController';
import { EventController } from './controllers/eventController';
import { createAuthRouter } from './routes/authRoutes';
import { createEventRouter } from './routes/eventRoutes';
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
  app.use(express.json());

  const userRepo = new PrismaUserRepository(prisma);
  const eventRepo = new PrismaEventRepository(prisma);

  const authService = new AuthService(userRepo);
  const eventService = new EventService(eventRepo, clock);

  const authController = new AuthController(authService);
  const eventController = new EventController(eventService);

  app.use('/api/auth', createAuthRouter(authController));
  app.use('/api/events', createEventRouter(eventController));

  app.use(errorHandler);
  return app;
}
