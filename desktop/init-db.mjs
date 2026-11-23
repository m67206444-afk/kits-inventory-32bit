// Creates the SQLite schema on first run, or upgrades and backs up an existing database,
// then runs the idempotent seed (slots).
import { mkdirSync, readFileSync, readdirSync, unlinkSync } from 'node:fs';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';

const KEEP_AUTO_BACKUPS = 10;
const url = process.env.LOCAL_DATABASE_URL ?? '';
// One connection, so per-connection PRAGMAs in the upgrade scripts apply to every statement.
const prisma = new PrismaClient({ datasourceUrl: `${url}${url.includes('?') ? '&' : '?'}connection_limit=1` });

const UPGRADES = [
  // Slot.area: several map areas can share a zone (added with the second floor plan).
  { file: 'upgrade-001-slot-area.sql', needed: async () => !(await columns('Slot')).includes('area') },
  // Kit.note (optional status note) and Kit.packedAt (packed for evacuation).
  { file: 'upgrade-002-kit-note-packed.sql', needed: async () => !(await columns('Kit')).includes('note') },
  // User accounts removed: the event's user name moves into KitEvent.actor and the User table is dropped.
  { file: 'upgrade-003-remove-users.sql', needed: async () => (await tables()).includes('User') },
];

function statements(file) {
  return readFileSync(new URL(`./${file}`, import.meta.url), 'utf8')
    .split(/;\s*(?:\r?\n|$)/)
    .map((s) => s.replace(/^\s*--.*$/gm, '').trim())
    .filter(Boolean);
}

async function columns(table) {
  const rows = await prisma.$queryRawUnsafe(`PRAGMA table_info("${table}")`);
  return rows.map((r) => r.name);
}

/**
 * Applies one upgrade script atomically: either every statement takes effect or none does, so a crash,
 * a pulled USB drive or unexpected data can never leave a half-upgraded database that blocks the next start.
 * PRAGMAs have no effect inside a transaction, so they run around it.
 */
async function applyUpgrade(file) {
  const all = statements(file);
  const isPragma = (s) => /^PRAGMA\b/i.test(s);
  // "… = OFF" pragmas (foreign keys off for table rebuilds) run before the transaction, "… = ON" after it.
  const pragmasBefore = all.filter((s) => isPragma(s) && /=\s*OFF/i.test(s));
  const pragmasAfter = all.filter((s) => isPragma(s) && /=\s*ON/i.test(s));
  for (const s of pragmasBefore) await prisma.$executeRawUnsafe(s);
  try {
    await prisma.$transaction(
      async (tx) => {
        for (const s of all.filter((x) => !isPragma(x))) await tx.$executeRawUnsafe(s);
      },
      { timeout: 10 * 60 * 1000, maxWait: 60 * 1000 },
    );
  } finally {
    for (const s of pragmasAfter) await prisma.$executeRawUnsafe(s);
  }
}

async function tables() {
  const rows = await prisma.$queryRawUnsafe("SELECT name FROM sqlite_master WHERE type = 'table'");
  return rows.map((r) => r.name);
}

async function autoBackup(label) {
  if (!url.startsWith('file:')) return;
  const dir = path.join(path.dirname(url.slice('file:'.length)), 'backups');
  mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:T.]/g, '-').slice(0, 23);
  const target = path.join(dir, `kits-${label}-${stamp}.db`);
  await prisma.$executeRawUnsafe(`VACUUM INTO '${target.replace(/'/g, "''")}'`);
  if (label === 'auto') {
    const old = readdirSync(dir).filter((f) => f.startsWith('kits-auto-') && f.endsWith('.db')).sort().reverse().slice(KEEP_AUTO_BACKUPS);
    for (const f of old) unlinkSync(path.join(dir, f));
  }
  console.log(`Backup: ${target}`);
}

try {
  if (!(await tables()).includes('Slot')) {
    const list = statements('schema.sql');
    for (const s of list) await prisma.$executeRawUnsafe(s);
    console.log(`Database created (${list.length} statements)`);
  } else {
    await autoBackup('auto');
    let backedUp = false;
    for (const upgrade of UPGRADES) {
      if (!(await upgrade.needed())) continue;
      // One backup before the first upgrade of this run (several upgrades can run within the same second).
      if (!backedUp) await autoBackup('before-upgrade');
      backedUp = true;
      await applyUpgrade(upgrade.file);
      console.log(`Database upgraded: ${upgrade.file}`);
    }
  }
} finally {
  await prisma.$disconnect();
}

// Skipped by tests that only exercise the schema upgrades.
if (process.env.KITS_SKIP_SEED !== '1') await import('./seed.mjs');
