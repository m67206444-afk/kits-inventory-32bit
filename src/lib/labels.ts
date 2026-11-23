import type { KitEventDTO, SlotDTO } from './types';

export const EVENT_LABELS: Record<KitEventDTO['type'], string> = {
  INTAKE: 'קליטה',
  REPAIRED: 'הועבר לשמיש',
  FAULT_REPORTED: 'דווחה תקלה',
  MOVED: 'הועבר עמדה',
  REMOVED: 'הוסר מהמערכת',
  PACKED: 'נארז לפינוי',
  NOTE_UPDATED: 'עודכנה הערה',
};

export const ZONE_LABELS = {
  SERVICEABLE: 'שמיש',
  UNSERVICEABLE: 'ממתין לתיקון',
} as const;

export function slotLabel(slot: Pick<SlotDTO, 'row' | 'col' | 'code'>): string {
  return `שורה ${slot.row} · עמדה ${slot.col} (${slot.code})`;
}

export const AREA_LABELS: Record<string, string> = {
  S: 'שמיש',
  U: 'ממתין לתיקון א׳',
  U2: 'ממתין לתיקון ב׳',
  U3: 'ממתין לתיקון ג׳',
};
