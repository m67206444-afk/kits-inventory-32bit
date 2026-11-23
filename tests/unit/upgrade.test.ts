import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';

const ROOT = path.resolve(__dirname, '../..');

/** Builds a database exactly as the previous release left it: one user, two events, one kit in a slot. */
async function oldDatabase() {
  const dir = mkdtempSync(path.join(tmpdir(), 'kits-old-'));
  const url = `file:${path.join(dir, 'kits.db').replace(/\\/g, '/')}`;
  const db = new PrismaClient({ datasourceUrl: url });
  const ddl = readFileSync(path.join(__dirname, 'fixtures/old-schema.sql'), 'utf8')
    .split(/;\s*(?:\r?\n|$)/)
    .map((s) => s.replace(/^\s*--.*$/gm, '').trim())
    .filter(Boolean);
  for (const s of ddl) await db.$executeRawUnsafe(s);
  await db.$executeRawUnsafe(`INSERT INTO "User" (id, username, passwordHash, fullName, clearance, updatedAt) VALUES ('u1', 'admin', 'x', 'ישראל ישראלי', 4, CURRENT_TIMESTAMP)`);
  await db.$executeRawUnsafe(`INSERT INTO "Slot" (id, code, area, zone, row, col) VALUES ('s1', 'S-01-1', 'S', 'SERVICEABLE', 1, 1)`);
  await db.$executeRawUnsafe(`INSERT INTO "Kit" (id, sku, serial, status, slotId, updatedAt) VALUES ('k1', '639370154', 'SN-OLD', 'SERVICEABLE', 's1', CURRENT_TIMESTAMP)`);
  await db.$executeRawUnsafe(`INSERT INTO "KitEvent" (id, kitId, type, toSlot, userId) VALUES ('e1', 'k1', 'INTAKE', 'S-01-1', 'u1'), ('e2', 'k1', 'REPAIRED', 'S-01-1', 'u1')`);
  await db.$disconnect();
  return { url, dir };
}

function runInit(url: string) {
  try {
    execFileSync(process.execPath, [path.join(ROOT, 'desktop/init-db.mjs')], {
      env: { ...process.env, LOCAL_DATABASE_URL: url, KITS_SKIP_SEED: '1' },
      stdio: 'pipe',
    });
  } catch (err) {
    const stderr = String((err as { stderr?: Buffer }).stderr ?? '');
    const reason = stderr.match(/Message: `[^`]*`/)?.[0] ?? stderr.match(/Error: .*/)?.[0] ?? stderr.slice(-300);
    throw new Error(`init-db failed: ${reason}`);
  }
}

describe('an upgrade that fails part-way (power loss, unexpected data)', () => {
  it('leaves the database exactly as it was, so the next start can retry', async () => {
    const { url } = await oldDatabase();
    const db = new PrismaClient({ datasourceUrl: url });
    // Makes upgrade 003 fail after it has already created new_KitEvent (its INSERT … SELECT reads User.fullName).
    await db.$executeRawUnsafe('ALTER TABLE "User" RENAME COLUMN "fullName" TO "name"');
    await db.$disconnect();
    expect(() => runInit(url)).toThrow();

    const after = new PrismaClient({ datasourceUrl: url });
    try {
      const tables = (await after.$queryRawUnsafe<{ name: string }[]>("SELECT name FROM sqlite_master WHERE type='table'")).map((t) => t.name);
      expect(tables).not.toContain('new_KitEvent');
      expect(tables).toContain('User');
      expect(tables).toContain('KitEvent');
      expect(await after.$queryRawUnsafe<{ n: bigint }[]>('SELECT COUNT(*) AS n FROM "KitEvent"')).toEqual([{ n: 2n }]);
      // Once the cause is gone, the next start completes the upgrade.
      await after.$executeRawUnsafe('ALTER TABLE "User" RENAME COLUMN "name" TO "fullName"');
      await after.$disconnect();
      runInit(url);
      expect((await after.kitEvent.findMany()).map((e) => e.actor)).toEqual(['ישראל ישראלי', 'ישראל ישראלי']);
    } finally {
      await after.$disconnect();
    }
  });
});

describe('upgrading a database from the previous release', () => {
  it('removes users, keeps every event with its user name, and adds note/packedAt', async () => {
    const { url } = await oldDatabase();
    runInit(url);
    const db = new PrismaClient({ datasourceUrl: url });
    try {
      const tables = (await db.$queryRawUnsafe<{ name: string }[]>("SELECT name FROM sqlite_master WHERE type='table'")).map((t) => t.name);
      expect(tables).not.toContain('User');
      const events = await db.kitEvent.findMany({ orderBy: { id: 'asc' } });
      expect(events.map((e) => [e.id, e.type, e.actor])).toEqual([
        ['e1', 'INTAKE', 'ישראל ישראלי'],
        ['e2', 'REPAIRED', 'ישראל ישראלי'],
      ]);
      const kit = await db.kit.findUniqueOrThrow({ where: { id: 'k1' }, include: { slot: true } });
      expect(kit.slot?.code).toBe('S-01-1');
      expect(kit.note).toBeNull();
      expect(kit.packedAt).toBeNull();
      // Running the upgrade again is harmless.
      await db.$disconnect();
      runInit(url);
      expect(await db.kitEvent.count()).toBe(2);
    } finally {
      await db.$disconnect();
    }
  });
});
