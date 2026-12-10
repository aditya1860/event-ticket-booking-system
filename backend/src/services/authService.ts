import bcrypt from 'bcryptjs';
import { ConflictError } from '../errors/AppError';
import { IUserRepository, PublicUser, UserRecord } from '../repositories/interfaces';

const BCRYPT_ROUNDS = 10;

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
}

export class AuthService {
  constructor(private readonly userRepo: IUserRepository) {}

  /**
   * Registers a new standard USER account.
   * Role is always forced to USER regardless of caller input to prevent privilege escalation.
   */
  async register(input: RegisterInput): Promise<PublicUser> {
    const normalizedEmail = input.email.trim().toLowerCase();
    const existing = await this.userRepo.findByEmail(normalizedEmail);
    if (existing) {
      throw new ConflictError('An account with this email already exists', 'EMAIL_EXISTS');
    }

    const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
    const created = await this.userRepo.create({
      name: input.name.trim(),
      email: normalizedEmail,
      passwordHash,
      role: 'USER',
    });

    return this.toPublicUser(created);
  }

  private toPublicUser(user: UserRecord): PublicUser {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      createdAt: user.createdAt,
    };
  }
}
