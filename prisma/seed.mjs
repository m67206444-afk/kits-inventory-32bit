import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

// Floor plan areas. Codes are `${area}-${row}-${col}`; existing codes are kept, so kits stay in their slots
// when an area grows. Areas are only ever extended, never shrunk.
const LAYOUT = [
  { area: 'S', zone: 'SERVICEABLE', rows: 15, cols: 4, paired: true },
  { area: 'U', zone: 'UNSERVICEABLE', rows: 17, cols: 3, paired: false },
  { area: 'U2', zone: 'UNSERVICEABLE', rows: 18, cols: 4, paired: false },
  { area: 'U3', zone: 'UNSERVICEABLE', rows: 10, cols: 7, paired: false },
];

async function seedSlots() {
  for (const { area, zone, rows, cols, paired } of LAYOUT) {
    for (let row = 1; row <= rows; row++) {
      for (let col = 1; col <= cols; col++) {
        const code = `${area}-${String(row).padStart(2, '0')}-${col}`;
        const geometry = { area, zone, row, col, pairIndex: paired ? Math.ceil(col / 2) : null };
        await prisma.slot.upsert({ where: { code }, update: geometry, create: { code, ...geometry } });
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
