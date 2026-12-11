import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { Role } from '@prisma/client';
import { ForbiddenError, UnauthorizedError } from '../errors/AppError';
import { getEnv } from '../config/env';

export interface AuthUser {
  userId: string;
  role: Role;
  email: string;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export function authenticate(req: Request, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    next(new UnauthorizedError('Missing or invalid authorization header'));
    return;
  }

  const token = header.slice('Bearer '.length).trim();
  if (!token) {
    next(new UnauthorizedError('Missing bearer token'));
    return;
  }

  try {
    const env = getEnv();
    const payload = jwt.verify(token, env.JWT_SECRET, {
      algorithms: ['HS256'],
    }) as Partial<{ sub: unknown; role: unknown; email: unknown; iat: unknown; exp: unknown }>;

    if (
      typeof payload.sub !== 'string' ||
      payload.sub.length === 0 ||
      (payload.role !== 'USER' && payload.role !== 'ADMIN') ||
      typeof payload.email !== 'string' ||
      payload.email.length === 0 ||
      typeof payload.iat !== 'number' ||
      typeof payload.exp !== 'number'
    ) {
      next(new UnauthorizedError('Invalid token claims'));
      return;
    }

    req.user = {
      userId: payload.sub,
      role: payload.role,
      email: payload.email,
    };
    next();
  } catch {
    next(new UnauthorizedError('Invalid or expired token'));
  }
}

export function requireRole(role: Role) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new UnauthorizedError('Authentication required'));
      return;
    }
    if (req.user.role !== role) {
      next(new ForbiddenError('Admin access required'));
      return;
    }
    next();
  };
}
