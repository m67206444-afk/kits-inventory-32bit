import { KitEventType, KitStatus, Prisma, PrismaClient, Zone } from '@prisma/client';
import { prisma as defaultDb } from './prisma';
import { HttpError } from './api';
import type { IntakeInput, KitActionInput } from './validation';

type Tx = Prisma.TransactionClient;

async function freeSlot(tx: Tx, slotId: string, zone: Zone) {
  const slot = await tx.slot.findUnique({ where: { id: slotId }, include: { kit: { select: { id: true } } } });
  if (!slot) throw new HttpError(404, 'העמדה לא נמצאה');
  if (slot.zone !== zone) {
    throw new HttpError(400, zone === 'SERVICEABLE' ? 'יש לבחור עמדה באזור השמיש' : 'יש לבחור עמדה באזור הממתין לתיקון');
  }
  if (slot.kit) throw new HttpError(409, 'העמדה תפוסה');
  return slot;
}

function log(tx: Tx, data: { kitId: string; type: KitEventType; fromSlot?: string | null; toSlot?: string | null; note?: string | null }) {
  return tx.kitEvent.create({ data });
}

/** Statuses a serial number can be taken in again from (the kit is no longer on the map). */
const OFF_MAP: KitStatus[] = ['REMOVED', 'PACKED'];

export async function intakeKit(input: IntakeInput, db: PrismaClient = defaultDb) {
  return db.$transaction(async (tx) => {
    const slot = await freeSlot(tx, input.slotId, 'UNSERVICEABLE');
    const existing = await tx.kit.findUnique({ where: { serial: input.serial } });
    if (existing && !OFF_MAP.includes(existing.status)) {
      throw new HttpError(409, 'מספר סידורי זה כבר קיים במערכת');
    }
    const data = {
      sku: input.sku,
      status: KitStatus.UNSERVICEABLE,
      faultDescription: input.faultDescription,
      note: input.note ?? null,
      packedAt: null,
      intakeDate: new Date(),
      slotId: slot.id,
    };
    const kit = existing
      ? await tx.kit.update({ where: { id: existing.id }, data })
      : await tx.kit.create({ data: { ...data, serial: input.serial } });
    await log(tx, { kitId: kit.id, type: 'INTAKE', toSlot: slot.code, note: input.faultDescription });
    return kit;
  });
}

export async function applyKitAction(kitId: string, input: KitActionInput, db: PrismaClient = defaultDb) {
  return db.$transaction(async (tx) => {
    const kit = await tx.kit.findUnique({ where: { id: kitId }, include: { slot: true } });
    if (!kit || OFF_MAP.includes(kit.status)) throw new HttpError(404, 'הקיט לא נמצא');
    const fromSlot = kit.slot?.code ?? null;

    switch (input.action) {
      case 'repair': {
        if (kit.status !== 'UNSERVICEABLE') throw new HttpError(400, 'הקיט אינו ממתין לתיקון');
        const slot = await freeSlot(tx, input.slotId, 'SERVICEABLE');
        const updated = await tx.kit.update({
          where: { id: kit.id },
          data: { status: 'SERVICEABLE', slotId: slot.id, faultDescription: null, ...(input.note !== undefined && { note: input.note }) },
        });
        await log(tx, { kitId, type: 'REPAIRED', fromSlot, toSlot: slot.code, note: kit.faultDescription });
        return updated;
      }
      case 'fault': {
        if (kit.status !== 'SERVICEABLE') throw new HttpError(400, 'הקיט כבר מסומן כלא שמיש');
        const slot = await freeSlot(tx, input.slotId, 'UNSERVICEABLE');
        const updated = await tx.kit.update({
          where: { id: kit.id },
          data: {
            status: 'UNSERVICEABLE',
            slotId: slot.id,
            faultDescription: input.faultDescription,
            intakeDate: new Date(),
            ...(input.note !== undefined && { note: input.note }),
          },
        });
        await log(tx, { kitId, type: 'FAULT_REPORTED', fromSlot, toSlot: slot.code, note: input.faultDescription });
        return updated;
      }
      case 'move': {
        const zone: Zone = kit.status === 'SERVICEABLE' ? 'SERVICEABLE' : 'UNSERVICEABLE';
        const slot = await freeSlot(tx, input.slotId, zone);
        const updated = await tx.kit.update({ where: { id: kit.id }, data: { slotId: slot.id } });
        await log(tx, { kitId, type: 'MOVED', fromSlot, toSlot: slot.code });
        return updated;
      }
      case 'swap': {
        const other = await tx.kit.findUnique({ where: { id: input.otherKitId }, include: { slot: true } });
        if (!other || OFF_MAP.includes(other.status) || !other.slot) throw new HttpError(404, 'הקיט השני לא נמצא');
        if (!kit.slot) throw new HttpError(400, 'הקיט אינו נמצא בעמדה');
        if (other.id === kit.id) throw new HttpError(400, 'לא ניתן להחליף קיט עם עצמו');
        if (other.slot.zone !== kit.slot.zone) throw new HttpError(400, 'אפשר להחליף מקומות רק בין קיטים באותו אזור');
        // Free one slot first so the one-kit-per-slot rule holds at every step.
        await tx.kit.update({ where: { id: kit.id }, data: { slotId: null } });
        await tx.kit.update({ where: { id: other.id }, data: { slotId: kit.slot.id } });
        const updated = await tx.kit.update({ where: { id: kit.id }, data: { slotId: other.slot.id } });
        await log(tx, { kitId: kit.id, type: 'MOVED', fromSlot: kit.slot.code, toSlot: other.slot.code, note: 'החלפת מקומות' });
        await log(tx, { kitId: other.id, type: 'MOVED', fromSlot: other.slot.code, toSlot: kit.slot.code, note: 'החלפת מקומות' });
        return updated;
      }
      case 'note': {
        const updated = await tx.kit.update({ where: { id: kit.id }, data: { note: input.note ?? null } });
        await log(tx, { kitId, type: 'NOTE_UPDATED', note: input.note ?? null });
        return updated;
      }
      case 'pack': {
        if (kit.status !== 'SERVICEABLE') throw new HttpError(400, 'רק קיט שמיש יכול להיארז לפינוי');
        const updated = await tx.kit.update({ where: { id: kit.id }, data: { status: 'PACKED', slotId: null, packedAt: new Date() } });
        await log(tx, { kitId, type: 'PACKED', fromSlot, note: kit.note });
        return updated;
      }
      case 'remove': {
        const updated = await tx.kit.update({ where: { id: kit.id }, data: { status: 'REMOVED', slotId: null } });
        await log(tx, { kitId, type: 'REMOVED', fromSlot });
        return updated;
      }
    }
  });
}

/** Permanently deletes a row from the "packed for evacuation" list (the kit and its history). Only packed kits. */
export async function deletePackedKit(kitId: string, db: PrismaClient = defaultDb) {
  return db.$transaction(async (tx) => {
    const kit = await tx.kit.findUnique({ where: { id: kitId }, select: { status: true } });
    if (!kit) throw new HttpError(404, 'הקיט לא נמצא');
    if (kit.status !== 'PACKED') throw new HttpError(400, 'אפשר למחוק רק קיט מרשימת "נארז לפינוי"');
    await tx.kitEvent.deleteMany({ where: { kitId } });
    await tx.kit.delete({ where: { id: kitId } });
  });
}

export type PackedRow = {
  id: string;
  serial: string;
  sku: string;
  note: string | null;
  packedAt: string;
  fromSlot: string | null;
};

/** Kits packed for evacuation, newest first, with the slot each one was packed from. */
export async function loadPackedKits(db: PrismaClient = defaultDb): Promise<PackedRow[]> {
  const kits = await db.kit.findMany({
    where: { status: 'PACKED' },
    orderBy: { packedAt: 'desc' },
    include: { events: { where: { type: 'PACKED' }, orderBy: { createdAt: 'desc' }, take: 1, select: { fromSlot: true } } },
  });
  return kits.map((k) => ({
    id: k.id,
    serial: k.serial,
    sku: k.sku,
    note: k.note,
    packedAt: (k.packedAt ?? k.updatedAt).toISOString(),
    fromSlot: k.events[0]?.fromSlot ?? null,
  }));
}
