import { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { AuthService } from '../services/authService';

const registerSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(100),
  email: z.string().trim().email('Valid email is required'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(72, 'Password must not exceed 72 characters')
    .refine((val) => Buffer.byteLength(val, 'utf8') <= 72, 'Password exceeds 72-byte bcrypt limit'),
});

const loginSchema = z.object({
  email: z.string().trim().email('Valid email is required'),
  password: z
    .string()
    .min(1, 'Password is required')
    .max(72, 'Password must not exceed 72 characters')
    .refine((val) => Buffer.byteLength(val, 'utf8') <= 72, 'Password exceeds 72-byte bcrypt limit'),
});

export class AuthController {
  constructor(private readonly authService: AuthService) {}

  register = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const parsed = registerSchema.parse(req.body);
      const user = await this.authService.register(parsed);
      res.status(201).json({ user });
    } catch (err) {
      next(err);
    }
  };

  login = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const parsed = loginSchema.parse(req.body);
      const result = await this.authService.login(parsed);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  };
}
