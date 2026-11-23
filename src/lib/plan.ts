import type { SlotDTO } from './types';

/*
 * Floor plan geometry, traced from the drawing (unchanged from the original BuildingPlan).
 * Coordinates are drawing units: one kit square is CELL_W × CELL_H units, and the CSS variables
 * --u / --v convert units to pixels from the existing square size (--w × --h).
 */
export const CELL_W = 5.7;
export const CELL_H = 6.5;
export const PLAN_W = 232;
export const PLAN_H = 284;

export type Anchor = { left?: number; right?: number; top?: number; bottom?: number };
export type Box = { left: number; top: number; w: number; h: number };

/** Where each kit area sits in the drawing; areas grow away from the wall they are anchored to. */
export const AREA_ANCHORS: Record<string, Anchor> = {
  S: { right: 186.5, top: 17.5 },
  U: { left: 127.5, top: 17.5 },
  U2: { left: 142, bottom: 280 },
  U3: { left: 34.5, bottom: 280 },
};

export function areaBox(anchor: Anchor, cols: number, rows: number): Box {
  const w = cols * CELL_W;
  const h = rows * CELL_H;
  const left = anchor.left ?? (anchor.right ?? 0) - w;
  const top = anchor.top ?? (anchor.bottom ?? 0) - h;
  return { left, top, w, h };
}

/** Box of one area from its slots, or null when the area is unknown or empty. */
export function areaBoxForSlots(area: string, slots: SlotDTO[]): Box | null {
  const anchor = AREA_ANCHORS[area];
  const own = slots.filter((s) => s.area === area);
  if (!anchor || own.length === 0) return null;
  return areaBox(anchor, Math.max(...own.map((s) => s.col)), Math.max(...own.map((s) => s.row)));
}
