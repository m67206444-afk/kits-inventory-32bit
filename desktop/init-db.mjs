// Creates the SQLite schema on first run (or takes an automatic backup of an existing database),
// then runs the idempotent seed (slots + admin).
import { mkdirSync, readFileSync, readdirSync, unlinkSync } from 'node:fs';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';

const KEEP_AUTO_BACKUPS = 10;
const prisma = new PrismaClient();

async function autoBackup() {
  const url = process.env.LOCAL_DATABASE_URL ?? '';
  if (!url.startsWith('file:')) return;
  const dir = path.join(path.dirname(url.slice('file:'.length)), 'backups');
  mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);
  const target = path.join(dir, `kits-auto-${stamp}.db`);
  await prisma.$executeRawUnsafe(`VACUUM INTO '${target.replace(/'/g, "''")}'`);
  const old = readdirSync(dir).filter((f) => f.startsWith('kits-auto-') && f.endsWith('.db')).sort().reverse().slice(KEEP_AUTO_BACKUPS);
  for (const f of old) unlinkSync(path.join(dir, f));
  console.log(`Automatic backup: ${target}`);
}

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
  } else {
    await autoBackup();
  }
} finally {
  await prisma.$disconnect();
}

await import('./seed.mjs');
