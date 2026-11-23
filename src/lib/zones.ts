import { areaBoxForSlots, type Box } from './plan';
import type { SlotDTO } from './types';

/** Logical zones of the building map; clicking one focuses the view on it. */
export type ZoneDef = { id: string; label: string; short: string; areas: string[] };

export const ZONES: ZoneDef[] = [
  { id: 'entrance', label: 'אזור הכניסה – שמיש וממתין לתיקון', short: 'אזור הכניסה', areas: ['S', 'U'] },
  { id: 'south-east', label: 'ממתין לתיקון ב׳', short: 'ממתין לתיקון ב׳', areas: ['U2'] },
  { id: 'south-west', label: 'ממתין לתיקון ג׳', short: 'ממתין לתיקון ג׳', areas: ['U3'] },
];

export function zoneOfArea(area: string): ZoneDef | undefined {
  return ZONES.find((z) => z.areas.includes(area));
}

/** Smallest box (drawing units) that holds every area of the zone, plus room for the area name tags. */
export function zoneBox(zoneId: string, slots: SlotDTO[], pad = 0): Box | null {
  const zone = ZONES.find((z) => z.id === zoneId);
  const boxes = (zone?.areas ?? []).map((a) => areaBoxForSlots(a, slots)).filter((b): b is Box => b !== null);
  if (boxes.length === 0) return null;
  const left = Math.min(...boxes.map((b) => b.left)) - pad;
  const top = Math.min(...boxes.map((b) => b.top)) - pad;
  const right = Math.max(...boxes.map((b) => b.left + b.w)) + pad;
  const bottom = Math.max(...boxes.map((b) => b.top + b.h)) + pad;
  return { left, top, w: right - left, h: bottom - top };
}
