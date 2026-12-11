import { Prisma, PrismaClient } from '@prisma/client';
import { ConflictError } from '../errors/AppError';
import { CreateUserInput, IUserRepository, UserRecord } from './interfaces';

export class PrismaUserRepository implements IUserRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findByEmail(email: string): Promise<UserRecord | null> {
    return this.prisma.user.findUnique({ where: { email } });
  }

  async findById(id: string): Promise<UserRecord | null> {
    return this.prisma.user.findUnique({ where: { id } });
  }

  async create(data: CreateUserInput): Promise<UserRecord> {
    try {
      return await this.prisma.user.create({ data });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictError('An account with this email already exists', 'EMAIL_EXISTS');
      }
      throw err;
    }
  }
}
