import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { BUNDLED_CATALOG, parseCatalog, type Catalog } from './catalog';

/** Reads the catalog file next to the program; falls back to the bundled copy if it is missing or invalid. */
export async function loadCatalog(file = process.env.KITS_CATALOG_PATH): Promise<Catalog> {
  const target = file || path.join(process.cwd(), 'data', 'kits-catalog', 'catalog.json');
  try {
    return parseCatalog(JSON.parse(await readFile(target, 'utf8')));
  } catch (err) {
    if ((err as NodeJS.ErrnoException)?.code !== 'ENOENT') console.warn(`Kit catalog at ${target} is invalid; using the bundled copy.`, err);
    return BUNDLED_CATALOG;
  }
}
