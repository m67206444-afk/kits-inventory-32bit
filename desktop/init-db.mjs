// Creates the SQLite schema on first run, then runs the idempotent seed (slots + admin).
import { readFileSync } from 'node:fs';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

try {
  const existing = await prisma.$queryRawUnsafe("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'User'");
  if (existing.length === 0) {
    const sql = readFileSync(new URL('./schema.sql', import.meta.url), 'utf8');
    const statements = sql
      .split(/;\s*(?:\r?\n|$)/)
      .map((s) => s.replace(/^\s*--.*$/gm, '').trim())
      .filter(Boolean);
    for (const statement of statements) await prisma.$executeRawUnsafe(statement);
    console.log(`Database created (${statements.length} statements)`);
  }
} finally {
  await prisma.$disconnect();
}

await import('./seed.mjs');
