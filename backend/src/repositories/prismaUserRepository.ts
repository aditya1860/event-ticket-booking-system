import { PrismaClient } from '@prisma/client';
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
    return this.prisma.user.create({ data });
  }
}
