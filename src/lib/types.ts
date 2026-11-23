export type Zone = 'SERVICEABLE' | 'UNSERVICEABLE';

export type KitDTO = {
  id: string;
  sku: string;
  serial: string;
  status: Zone;
  faultDescription: string | null;
  note: string | null;
  intakeDate: string;
};

export type SlotDTO = {
  id: string;
  code: string;
  area: string;
  zone: Zone;
  row: number;
  col: number;
  pairIndex: number | null;
  kit: KitDTO | null;
};

export type KitEventDTO = {
  id: string;
  type: 'INTAKE' | 'REPAIRED' | 'FAULT_REPORTED' | 'MOVED' | 'REMOVED' | 'PACKED' | 'NOTE_UPDATED';
  fromSlot: string | null;
  toSlot: string | null;
  note: string | null;
  /** Who did it; only events from before user accounts were removed have one. */
  actor: string | null;
  createdAt: string;
};

