import fs from 'node:fs';
import path from 'node:path';
import { prisma } from './prisma';
import { HttpError } from './api';

const KEEP = 20;

function sqliteFile(): string | null {
  const url = process.env.LOCAL_DATABASE_URL;
  return url?.startsWith('file:') ? url.slice('file:'.length) : null;
}

function prune(dir: string, prefix: string, keep: number) {
  const files = fs
    .readdirSync(dir)
    .filter((f) => f.startsWith(prefix) && f.endsWith('.db'))
    .sort()
    .reverse();
  for (const f of files.slice(keep)) fs.unlinkSync(path.join(dir, f));
}

/** Writes a consistent copy of the SQLite database (VACUUM INTO) to a "backups" folder next to it. */
export async function backupDatabase(): Promise<string> {
  const file = sqliteFile();
  if (!file) throw new HttpError(400, 'גיבוי זמין רק בגרסת התוכנה המקומית');
  const dir = path.join(path.dirname(file), 'backups');
  fs.mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:T.]/g, '-').slice(0, 23);
  const target = path.join(dir, `kits-manual-${stamp}.db`);
  await prisma.$executeRawUnsafe(`VACUUM INTO '${target.replace(/'/g, "''")}'`);
  prune(dir, 'kits-manual-', KEEP);
  return target;
}
