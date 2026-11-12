export type Zone = 'SERVICEABLE' | 'UNSERVICEABLE';

export type KitDTO = {
  id: string;
  sku: string;
  serial: string;
  status: Zone;
  faultDescription: string | null;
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
  type: 'INTAKE' | 'REPAIRED' | 'FAULT_REPORTED' | 'MOVED' | 'REMOVED';
  fromSlot: string | null;
  toSlot: string | null;
  note: string | null;
  user: string;
  createdAt: string;
};

export type UserDTO = {
  id: string;
  username: string;
  fullName: string;
  roleTitle: string;
  clearance: number;
  active: boolean;
  createdAt: string;
};
