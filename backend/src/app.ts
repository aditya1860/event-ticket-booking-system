import express, { Express } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { PrismaClient } from '@prisma/client';
import { PrismaUserRepository } from './repositories/prismaUserRepository';
import { AuthService } from './services/authService';
import { AuthController } from './controllers/authController';
import { createAuthRouter } from './routes/authRoutes';
import { errorHandler } from './middleware/errorHandler';

export function createApp(prismaClient?: PrismaClient): Express {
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
  const authService = new AuthService(userRepo);
  const authController = new AuthController(authService);

  app.use('/api/auth', createAuthRouter(authController));

  app.use(errorHandler);
  return app;
}
