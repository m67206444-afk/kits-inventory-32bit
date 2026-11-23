import { prisma } from './prisma';
import type { StatusFilter } from './kitFilters';

export type KitRow = {
  id: string;
  serial: string;
  sku: string;
  status: 'SERVICEABLE' | 'UNSERVICEABLE';
  faultDescription: string | null;
  note: string | null;
  intakeDate: string;
  area: string;
  slotCode: string;
  row: number;
  col: number;
};

const AREA_ORDER = ['S', 'U', 'U2', 'U3'];

/** Kits currently in a slot (removed kits excluded), ordered by area, row and position. */
export async function loadKitRows(filter: StatusFilter): Promise<KitRow[]> {
  const status =
    filter === 'serviceable' ? ['SERVICEABLE' as const] : filter === 'unserviceable' ? ['UNSERVICEABLE' as const] : ['SERVICEABLE' as const, 'UNSERVICEABLE' as const];
  const kits = await prisma.kit.findMany({
    where: { status: { in: status }, slotId: { not: null } },
    include: { slot: true },
  });
  const rank = (area: string) => {
    const i = AREA_ORDER.indexOf(area);
    return i === -1 ? AREA_ORDER.length : i;
  };
  return kits
    .filter((k) => k.slot)
    .map((k) => ({
      id: k.id,
      serial: k.serial,
      sku: k.sku,
      status: k.status as KitRow['status'],
      faultDescription: k.faultDescription,
      note: k.note,
      intakeDate: k.intakeDate.toISOString(),
      area: k.slot!.area,
      slotCode: k.slot!.code,
      row: k.slot!.row,
      col: k.slot!.col,
    }))
    .sort((a, b) => rank(a.area) - rank(b.area) || a.area.localeCompare(b.area) || a.row - b.row || a.col - b.col);
}
