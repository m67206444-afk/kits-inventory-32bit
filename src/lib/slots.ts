import type { PrismaClient } from '@prisma/client';
import type { SlotDTO } from './types';

export async function loadSlots(db: PrismaClient): Promise<SlotDTO[]> {
  const slots = await db.slot.findMany({
    orderBy: [{ area: 'asc' }, { row: 'asc' }, { col: 'asc' }],
    include: {
      kit: { select: { id: true, sku: true, serial: true, status: true, faultDescription: true, note: true, intakeDate: true } },
    },
  });
  return slots.map((s) => ({
    id: s.id,
    code: s.code,
    area: s.area,
    zone: s.zone,
    row: s.row,
    col: s.col,
    pairIndex: s.pairIndex,
    kit: s.kit
      ? {
          id: s.kit.id,
          sku: s.kit.sku,
          serial: s.kit.serial,
          status: s.kit.status === 'SERVICEABLE' ? 'SERVICEABLE' : 'UNSERVICEABLE',
          faultDescription: s.kit.faultDescription,
          note: s.kit.note,
          intakeDate: s.kit.intakeDate.toISOString(),
        }
      : null,
  }));
}
