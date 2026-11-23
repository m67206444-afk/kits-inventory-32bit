import { execSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';

/** A fresh SQLite database with the current schema and a few slots in each zone. */
export async function freshDb() {
  const dir = mkdtempSync(path.join(tmpdir(), 'kits-test-'));
  const url = `file:${path.join(dir, 'test.db').replace(/\\/g, '/')}`;
  execSync('npx prisma db push --schema prisma/schema.local.prisma --skip-generate', {
    env: { ...process.env, LOCAL_DATABASE_URL: url, PRISMA_HIDE_UPDATE_MESSAGE: '1' },
    stdio: 'ignore',
  });
  const db = new PrismaClient({ datasourceUrl: url });
  for (const [area, zone] of [['S', 'SERVICEABLE'], ['U', 'UNSERVICEABLE']] as const)
    for (let col = 1; col <= 3; col++)
      await db.slot.create({ data: { code: `${area}-01-${col}`, area, zone, row: 1, col } });
  const slot = async (code: string) => (await db.slot.findUniqueOrThrow({ where: { code } })).id;
  return { db, url, dir, slot };
}
