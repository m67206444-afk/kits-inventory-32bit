import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import { applyKitAction, intakeKit, loadPackedKits } from '@/lib/kits';
import { intakeSchema, kitActionSchema } from '@/lib/validation';
import { freshDb } from './helpers';

let db: PrismaClient;
let slot: (code: string) => Promise<string>;

beforeAll(async () => {
  ({ db, slot } = await freshDb());
});
afterAll(() => db.$disconnect());

let n = 0;
async function intake(code: string, extra: { note?: string } = {}) {
  const input = intakeSchema.parse({ sku: '639370535', serial: `SN-${++n}`, slotId: await slot(code), faultDescription: 'תקלה', ...extra });
  return intakeKit(input, db);
}
const act = async (kitId: string, body: unknown) => applyKitAction(kitId, kitActionSchema.parse(body), db);
const slotOf = async (kitId: string) => (await db.kit.findUniqueOrThrow({ where: { id: kitId }, include: { slot: true } })).slot?.code ?? null;
async function serviceable(code: string) {
  const kit = await intake('U-01-3');
  await act(kit.id, { action: 'repair', slotId: await slot(code) });
  return kit;
}

describe('kits without user accounts', () => {
  it('logs intake events with no actor', async () => {
    const kit = await intake('U-01-1');
    const events = await db.kitEvent.findMany({ where: { kitId: kit.id } });
    expect(events).toHaveLength(1);
    expect(events[0].type).toBe('INTAKE');
    expect(events[0].actor).toBeNull();
    await act(kit.id, { action: 'remove' });
  });
});

describe('status note', () => {
  it('stores an optional note at intake, edits and clears it', async () => {
    const kit = await intake('U-01-1', { note: '  נבדק חלקית  ' });
    expect((await db.kit.findUniqueOrThrow({ where: { id: kit.id } })).note).toBe('נבדק חלקית');
    await act(kit.id, { action: 'note', note: 'עודכן' });
    expect((await db.kit.findUniqueOrThrow({ where: { id: kit.id } })).note).toBe('עודכן');
    await act(kit.id, { action: 'note', note: '' });
    expect((await db.kit.findUniqueOrThrow({ where: { id: kit.id } })).note).toBeNull();
    await act(kit.id, { action: 'remove' });
  });

  it('keeps the note when a repair does not send one', async () => {
    const kit = await intake('U-01-1', { note: 'שמור' });
    await act(kit.id, { action: 'repair', slotId: await slot('S-01-1') });
    expect((await db.kit.findUniqueOrThrow({ where: { id: kit.id } })).note).toBe('שמור');
    await act(kit.id, { action: 'remove' });
  });

  it('rejects a note longer than 500 characters', () => {
    expect(() => kitActionSchema.parse({ action: 'note', note: 'א'.repeat(501) })).toThrow();
    expect(() => kitActionSchema.parse({ action: 'note', note: 'א'.repeat(500) })).not.toThrow();
  });
});

describe('packed for evacuation', () => {
  it('frees the slot of a serviceable kit and lists it with date, note and slot', async () => {
    const kit = await serviceable('S-01-2');
    await act(kit.id, { action: 'note', note: 'ארגז 4' });
    await act(kit.id, { action: 'pack' });
    const after = await db.kit.findUniqueOrThrow({ where: { id: kit.id } });
    expect(after.status).toBe('PACKED');
    expect(after.slotId).toBeNull();
    expect(after.packedAt).toBeInstanceOf(Date);
    const rows = await loadPackedKits(db);
    expect(rows[0]).toMatchObject({ id: kit.id, sku: '639370535', note: 'ארגז 4', fromSlot: 'S-01-2' });
  });

  it('refuses to pack a kit waiting for repair', async () => {
    const kit = await intake('U-01-1');
    await expect(act(kit.id, { action: 'pack' })).rejects.toMatchObject({ status: 400 });
    await act(kit.id, { action: 'remove' });
  });

  it('allows a packed serial number to be taken in again', async () => {
    const packed = (await loadPackedKits(db))[0];
    const input = intakeSchema.parse({ sku: packed.sku, serial: packed.serial, slotId: await slot('U-01-2'), faultDescription: 'חזר' });
    const kit = await intakeKit(input, db);
    expect(kit.id).toBe(packed.id);
    expect(kit.status).toBe('UNSERVICEABLE');
    expect(kit.packedAt).toBeNull();
    await act(kit.id, { action: 'remove' });
  });
});

describe('swap', () => {
  it('exchanges two kits in the same zone', async () => {
    const a = await serviceable('S-01-1');
    const b = await serviceable('S-01-2');
    await act(a.id, { action: 'swap', otherKitId: b.id });
    expect(await slotOf(a.id)).toBe('S-01-2');
    expect(await slotOf(b.id)).toBe('S-01-1');
    await act(a.id, { action: 'remove' });
    await act(b.id, { action: 'remove' });
  });

  it('refuses to swap across zones', async () => {
    const a = await serviceable('S-01-1');
    const b = await intake('U-01-1');
    await expect(act(a.id, { action: 'swap', otherKitId: b.id })).rejects.toMatchObject({ status: 400 });
    expect(await slotOf(a.id)).toBe('S-01-1');
    expect(await slotOf(b.id)).toBe('U-01-1');
    await act(a.id, { action: 'remove' });
    await act(b.id, { action: 'remove' });
  });
});
