import { describe, expect, it } from 'vitest';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import bundled from '../../data/kits-catalog/catalog.json';
import { contrastRatio, normalizePartNumber, parseCatalog, resolveKit } from '@/lib/catalog';
import { loadCatalog } from '@/lib/catalog.server';

const catalog = parseCatalog(bundled);

const EXPECTED: [string, string, string][] = [
  ['639370154', 'MK-82 F/B', 'FB'],
  ['639370139', 'MK-84 F/B', 'FB'],
  ['639370105', 'BLU-109 F/B', 'FB'],
  ['639370493', 'MK-82 UTC', 'UTC_BDI'],
  ['639370634', 'MK-84 UTC', 'UTC_BDI'],
  ['639370675', 'MK-84 UTC', 'UTC_BDI'],
  ['639370691', 'UTC - BLU 109', 'UTC_BDI'],
  ['639371020', 'BDI MK-84 JMC', 'UTC_BDI'],
  ['639370212', 'SBRY MK 82', 'SABRY'],
  ['639370535', 'SABRY 84', 'SABRY'],
  ['639370816', 'NAJ 82', 'AJ_NAJ'],
  ['639370907', 'AJ 82', 'AJ_NAJ'],
  ['639370717', 'NAJ 84', 'AJ_NAJ'],
  ['639370881', 'AJ 84', 'AJ_NAJ'],
  ['639370741', 'BLU NAJ 109', 'AJ_NAJ'],
];

describe('kit catalog', () => {
  it('holds exactly the 15 specified kits', () => {
    expect(catalog.groups.flatMap((g) => g.kits)).toHaveLength(15);
  });

  it.each(EXPECTED)('resolves %s to %s (%s)', (pn, name, group) => {
    const hit = resolveKit(catalog, pn);
    expect(hit?.name).toBe(name);
    expect(hit?.group.id).toBe(group);
  });

  it('maps the groups to orange, blue, purple and yellow', () => {
    expect(catalog.groups.map((g) => [g.id, g.colorLabel])).toEqual([
      ['FB', 'כתום'],
      ['UTC_BDI', 'כחול'],
      ['SABRY', 'סגול'],
      ['AJ_NAJ', 'צהוב'],
    ]);
  });

  it('ignores spaces, dashes and other non-digits in a typed part number', () => {
    expect(normalizePartNumber(' 6393-70535 ')).toBe('639370535');
    expect(resolveKit(catalog, ' 6393-70535 ')?.name).toBe('SABRY 84');
    expect(resolveKit(catalog, 'מסח"א 639370535')?.name).toBe('SABRY 84');
  });

  it('returns null for unknown or empty part numbers', () => {
    expect(resolveKit(catalog, '123')).toBeNull();
    expect(resolveKit(catalog, '')).toBeNull();
    expect(resolveKit(catalog, 'abc')).toBeNull();
  });

  it('rejects a catalog with a duplicated part number', () => {
    const bad = structuredClone(bundled);
    bad.groups[1].kits.push({ partNumber: '639370154', name: 'dup' });
    expect(() => parseCatalog(bad)).toThrow();
  });

  it('keeps text readable on every group color (WCAG AA, 4.5:1)', () => {
    for (const g of catalog.groups) expect(contrastRatio(g.fill, g.ink)).toBeGreaterThanOrEqual(4.5);
  });

  it('falls back to the bundled catalog when the file is missing or broken', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'cat-'));
    const broken = path.join(dir, 'catalog.json');
    writeFileSync(broken, '{ not json');
    expect((await loadCatalog(broken)).groups).toHaveLength(4);
    expect((await loadCatalog(path.join(dir, 'missing.json'))).groups).toHaveLength(4);
  });

  it('reads an edited catalog file from disk', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'cat-'));
    const file = path.join(dir, 'catalog.json');
    const edited = structuredClone(bundled);
    edited.groups[0].kits[0].name = 'EDITED';
    writeFileSync(file, JSON.stringify(edited));
    expect(resolveKit(await loadCatalog(file), '639370154')?.name).toBe('EDITED');
  });
});
