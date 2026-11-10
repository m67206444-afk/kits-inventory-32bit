import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

const LAYOUT = [
  { zone: 'SERVICEABLE', prefix: 'S', rows: 11, cols: 4, paired: true },
  { zone: 'UNSERVICEABLE', prefix: 'U', rows: 13, cols: 3, paired: false },
];

async function seedSlots() {
  for (const { zone, prefix, rows, cols, paired } of LAYOUT) {
    for (let row = 1; row <= rows; row++) {
      for (let col = 1; col <= cols; col++) {
        const code = `${prefix}-${String(row).padStart(2, '0')}-${col}`;
        await prisma.slot.upsert({
          where: { code },
          update: {},
          create: { code, zone, row, col, pairIndex: paired ? Math.ceil(col / 2) : null },
        });
      }
    }
  }
}

async function seedAdmin() {
  const username = (process.env.SEED_ADMIN_USERNAME || 'admin').trim();
  const password = process.env.SEED_ADMIN_PASSWORD;
  if (!password || password.length < 6) {
    throw new Error('SEED_ADMIN_PASSWORD must be set (min 6 characters)');
  }
  if (password.length < 12) {
    console.warn('Warning: the seeded admin password is short; change it in the admin screen before real use.');
  }
  const exists = await prisma.user.findUnique({ where: { username } });
  if (exists) return;
  await prisma.user.create({
    data: {
      username,
      passwordHash: await bcrypt.hash(password, 12),
      fullName: process.env.SEED_ADMIN_FULLNAME || username,
      roleTitle: 'אדמין',
      clearance: 4,
    },
  });
}

try {
  await seedSlots();
  await seedAdmin();
  console.log('Seed completed');
} finally {
  await prisma.$disconnect();
}
