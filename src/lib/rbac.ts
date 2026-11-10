export const Clearance = {
  Basic: 1,
  View: 2,
  Operate: 3,
  Admin: 4,
} as const;

export const CLEARANCE_LABELS: Record<number, string> = {
  1: 'סיווג 1 – בסיסי',
  2: 'סיווג 2 – צפייה',
  3: 'סיווג 3 – תפעול שוטף',
  4: 'סיווג 4 – אדמין',
};

export const CLEARANCE_LEVELS = [1, 2, 3, 4] as const;
