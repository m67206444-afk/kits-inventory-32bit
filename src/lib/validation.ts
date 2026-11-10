import { z } from 'zod';

const text = (label: string, max: number) =>
  z
    .string({ required_error: `${label} הוא שדה חובה` })
    .trim()
    .min(1, `${label} הוא שדה חובה`)
    .max(max, `${label} ארוך מדי`);

export const loginSchema = z.object({
  username: z.string().trim().min(1, 'יש להזין שם משתמש').max(64),
  password: z.string().min(1, 'יש להזין סיסמה').max(200),
});

export const intakeSchema = z.object({
  sku: text('מק"ט', 64),
  serial: text('מספר סידורי', 64),
  slotId: z.string().min(1, 'יש לבחור מיקום'),
  faultDescription: text('תיאור תקלה', 1000),
});

export const kitActionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('repair'), slotId: z.string().min(1, 'יש לבחור עמדה') }),
  z.object({
    action: z.literal('fault'),
    slotId: z.string().min(1, 'יש לבחור עמדה'),
    faultDescription: text('תיאור תקלה', 1000),
  }),
  z.object({ action: z.literal('move'), slotId: z.string().min(1, 'יש לבחור עמדה') }),
  z.object({ action: z.literal('remove') }),
]);

const username = z
  .string()
  .trim()
  .regex(/^[a-zA-Z0-9._-]{3,32}$/, 'שם משתמש: 3–32 תווים באנגלית, ספרות, נקודה, מקף או קו תחתון');
const password = z.string().min(8, 'הסיסמה חייבת להכיל לפחות 8 תווים').max(200);
const clearance = z.number().int().min(1).max(4);

export const createUserSchema = z.object({
  username,
  password,
  fullName: text('שם מלא', 100),
  roleTitle: z.string().trim().max(100).default(''),
  clearance,
});

export const updateUserSchema = z.object({
  fullName: text('שם מלא', 100).optional(),
  roleTitle: z.string().trim().max(100).optional(),
  clearance: clearance.optional(),
  active: z.boolean().optional(),
  password: password.optional(),
});

export const registerSchema = z.object({
  username,
  password,
  fullName: text('שם מלא', 100),
});
