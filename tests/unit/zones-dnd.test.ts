import { describe, expect, it } from 'vitest';
import type { SlotDTO } from '@/lib/types';
import { areaBox, AREA_ANCHORS, CELL_H, CELL_W } from '@/lib/plan';
import { ZONES, zoneBox, zoneOfArea } from '@/lib/zones';
import { dropOutcome } from '@/lib/dnd';

function slot(area: string, row: number, col: number, kit?: Partial<NonNullable<SlotDTO['kit']>> | null): SlotDTO {
  const zone = area === 'S' ? 'SERVICEABLE' : 'UNSERVICEABLE';
  return {
    id: `${area}-${row}-${col}`,
    code: `${area}-${String(row).padStart(2, '0')}-${col}`,
    area,
    zone,
    row,
    col,
    pairIndex: null,
    kit: kit === undefined || kit === null ? null : { id: `k-${area}-${row}-${col}`, sku: '1', serial: 's', status: zone, faultDescription: null, note: null, intakeDate: '', ...kit },
  };
}

const LAYOUT: [string, number, number][] = [['S', 15, 4], ['U', 17, 3], ['U2', 18, 4], ['U3', 10, 7]];
const ALL = LAYOUT.flatMap(([a, rows, cols]) => [slot(a, rows, cols)]);

describe('zones', () => {
  it('defines the three agreed zones', () => {
    expect(ZONES.map((z) => [z.id, z.areas])).toEqual([
      ['entrance', ['S', 'U']],
      ['south-east', ['U2']],
      ['south-west', ['U3']],
    ]);
    expect(zoneOfArea('S')?.id).toBe('entrance');
    expect(zoneOfArea('U3')?.id).toBe('south-west');
  });

  it('keeps the existing area geometry (S right edge 186.5, top 17.5)', () => {
    expect(areaBox(AREA_ANCHORS.S, 4, 15)).toEqual({ left: 186.5 - 4 * CELL_W, top: 17.5, w: 4 * CELL_W, h: 15 * CELL_H });
  });

  it('the entrance zone box contains both the S and U areas', () => {
    const box = zoneBox('entrance', ALL)!;
    for (const [a, rows, cols] of LAYOUT.slice(0, 2)) {
      const b = areaBox(AREA_ANCHORS[a], cols, rows);
      expect(box.left).toBeLessThanOrEqual(b.left);
      expect(box.top).toBeLessThanOrEqual(b.top);
      expect(box.left + box.w).toBeGreaterThanOrEqual(b.left + b.w);
      expect(box.top + box.h).toBeGreaterThanOrEqual(b.top + b.h);
    }
  });

  it('returns null for a zone with no slots', () => {
    expect(zoneBox('entrance', [])).toBeNull();
  });
});

describe('drop outcome', () => {
  const okKit = { status: 'SERVICEABLE' as const };
  const badKit = { status: 'UNSERVICEABLE' as const };
  it.each([
    ['same square', slot('S', 1, 1, okKit), slot('S', 1, 1, okKit), 'none'],
    ['empty square in the same zone', slot('S', 1, 1, okKit), slot('S', 2, 1), 'move'],
    ['occupied square in the same zone', slot('S', 1, 1, okKit), slot('S', 2, 1, { ...okKit, id: 'other' }), 'swap'],
    ['serviceable onto empty waiting-for-repair square', slot('S', 1, 1, okKit), slot('U', 1, 1), 'fault'],
    ['waiting-for-repair onto empty serviceable square', slot('U2', 1, 1, badKit), slot('S', 1, 1), 'repair'],
    ['onto an occupied square in the other zone', slot('S', 1, 1, okKit), slot('U', 1, 1, badKit), 'reject'],
    ['between two waiting-for-repair areas (same zone)', slot('U', 1, 1, badKit), slot('U3', 1, 1), 'move'],
    ['from an empty square', slot('S', 1, 1), slot('S', 2, 1), 'none'],
  ] as const)('%s → %s', (_name, from, to, expected) => {
    expect(dropOutcome(from, to)).toBe(expected);
  });
});
