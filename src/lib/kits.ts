import { KitEventType, KitStatus, Prisma, Zone } from '@prisma/client';
import { prisma } from './prisma';
import { HttpError } from './api';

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

function log(
  tx: Tx,
  data: { kitId: string; type: KitEventType; userId: string; fromSlot?: string | null; toSlot?: string | null; note?: string | null },
) {
  return tx.kitEvent.create({ data });
}

export async function intakeKit(
  userId: string,
  input: { sku: string; serial: string; slotId: string; faultDescription: string },
) {
  return prisma.$transaction(async (tx) => {
    const slot = await freeSlot(tx, input.slotId, 'UNSERVICEABLE');
    const existing = await tx.kit.findUnique({ where: { serial: input.serial } });
    if (existing && existing.status !== 'REMOVED') {
      throw new HttpError(409, 'מספר סידורי זה כבר קיים במערכת');
    }
    const data = {
      sku: input.sku,
      status: KitStatus.UNSERVICEABLE,
      faultDescription: input.faultDescription,
      intakeDate: new Date(),
      slotId: slot.id,
    };
    const kit = existing
      ? await tx.kit.update({ where: { id: existing.id }, data })
      : await tx.kit.create({ data: { ...data, serial: input.serial } });
    await log(tx, { kitId: kit.id, type: 'INTAKE', userId, toSlot: slot.code, note: input.faultDescription });
    return kit;
  });
}

export type KitAction =
  | { action: 'repair'; slotId: string }
  | { action: 'fault'; slotId: string; faultDescription: string }
  | { action: 'move'; slotId: string }
  | { action: 'remove' };

export async function applyKitAction(userId: string, kitId: string, input: KitAction) {
  return prisma.$transaction(async (tx) => {
    const kit = await tx.kit.findUnique({ where: { id: kitId }, include: { slot: true } });
    if (!kit || kit.status === 'REMOVED') throw new HttpError(404, 'הקיט לא נמצא');
    const fromSlot = kit.slot?.code ?? null;

    switch (input.action) {
      case 'repair': {
        if (kit.status !== 'UNSERVICEABLE') throw new HttpError(400, 'הקיט אינו ממתין לתיקון');
        const slot = await freeSlot(tx, input.slotId, 'SERVICEABLE');
        const updated = await tx.kit.update({
          where: { id: kit.id },
          data: { status: 'SERVICEABLE', slotId: slot.id, faultDescription: null },
        });
        await log(tx, { kitId, type: 'REPAIRED', userId, fromSlot, toSlot: slot.code, note: kit.faultDescription });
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
          },
        });
        await log(tx, { kitId, type: 'FAULT_REPORTED', userId, fromSlot, toSlot: slot.code, note: input.faultDescription });
        return updated;
      }
      case 'move': {
        const zone: Zone = kit.status === 'SERVICEABLE' ? 'SERVICEABLE' : 'UNSERVICEABLE';
        const slot = await freeSlot(tx, input.slotId, zone);
        const updated = await tx.kit.update({ where: { id: kit.id }, data: { slotId: slot.id } });
        await log(tx, { kitId, type: 'MOVED', userId, fromSlot, toSlot: slot.code });
        return updated;
      }
      case 'remove': {
        const updated = await tx.kit.update({ where: { id: kit.id }, data: { status: 'REMOVED', slotId: null } });
        await log(tx, { kitId, type: 'REMOVED', userId, fromSlot });
        return updated;
      }
    }
  });
}
