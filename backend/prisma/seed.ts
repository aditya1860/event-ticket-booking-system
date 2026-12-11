import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

dotenv.config();

const prisma = new PrismaClient();

async function main(): Promise<void> {
  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_PROD_SEED !== 'true') {
    throw new Error('Demo seeding is disabled in production. Set ALLOW_PROD_SEED=true to override.');
  }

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

  const dayMs = 86_400_000;
  const now = Date.now();
  const sampleEvents = [
    {
      eventCode: 'JAZZ-2026',
      name: 'Midnight Jazz Quartet',
      venue: 'Blue Note Lounge',
      category: 'CONCERT' as const,
      dateTime: new Date(now + 7 * dayMs),
      ticketPrice: 4500,
      seatsAvailable: 40,
    },
    {
      eventCode: 'TSCONF-26',
      name: 'TypeScript Architecture Summit',
      venue: 'Metro Convention Center',
      category: 'CONFERENCE' as const,
      dateTime: new Date(now + 14 * dayMs),
      ticketPrice: 12000,
      seatsAvailable: 120,
    },
    {
      eventCode: 'DERBY-26',
      name: 'City Championship Final',
      venue: 'National Stadium',
      category: 'SPORTS' as const,
      dateTime: new Date(now + 21 * dayMs),
      ticketPrice: 7500,
      seatsAvailable: 0, // Sold-out demo event
    },
    {
      eventCode: 'HAMLET-26',
      name: 'Hamlet — Modern Revival',
      venue: 'Royal Playhouse',
      category: 'THEATRE' as const,
      dateTime: new Date(now + 30 * dayMs),
      ticketPrice: 5500,
      seatsAvailable: 25,
    },
  ];

  for (const ev of sampleEvents) {
    await prisma.event.upsert({
      where: { eventCode: ev.eventCode },
      update: {},
      create: ev,
    });
  }
  console.log(`Seeded ${sampleEvents.length} sample upcoming events.`);
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
