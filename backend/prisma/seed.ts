import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

dotenv.config();

const prisma = new PrismaClient();

async function main(): Promise<void> {
  const name = process.env.ADMIN_NAME ?? 'System Admin';
  const email = (process.env.ADMIN_EMAIL ?? 'admin@eventbook.local').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD ?? 'AdminPassword123!';

  const passwordHash = await bcrypt.hash(password, 10);

  await prisma.user.upsert({
    where: { email },
    update: { name, passwordHash, role: 'ADMIN' },
    create: { name, email, passwordHash, role: 'ADMIN' },
  });

  console.log(`Seeded admin user: ${email}`);
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
