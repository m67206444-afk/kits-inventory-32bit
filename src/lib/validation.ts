import { z } from 'zod';

export const NOTE_MAX = 500;

const text = (label: string, max: number) =>
  z
    .string({ required_error: `${label} הוא שדה חובה` })
    .trim()
    .min(1, `${label} הוא שדה חובה`)
    .max(max, `${label} ארוך מדי`);

/** Optional status note: left out = keep the current note, an empty string = clear it. */
const note = z
  .string()
  .trim()
  .max(NOTE_MAX, `ההערה ארוכה מדי (עד ${NOTE_MAX} תווים)`)
  .optional()
  .transform((v) => (v === undefined ? undefined : v || null));

export const intakeSchema = z.object({
  sku: text('מסח"א / מק"ט', 64),
  serial: text('מספר סידורי', 64),
  slotId: z.string().min(1, 'יש לבחור מיקום'),
  faultDescription: text('תיאור תקלה', 1000),
  note,
});

const slotId = z.string().min(1, 'יש לבחור עמדה');

export const kitActionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('repair'), slotId, note }),
  z.object({ action: z.literal('fault'), slotId, faultDescription: text('תיאור תקלה', 1000), note }),
  z.object({ action: z.literal('move'), slotId }),
  z.object({ action: z.literal('swap'), otherKitId: z.string().min(1, 'יש לבחור קיט') }),
  z.object({ action: z.literal('note'), note }),
  z.object({ action: z.literal('pack') }),
  z.object({ action: z.literal('remove') }),
]);

export type IntakeInput = z.infer<typeof intakeSchema>;
export type KitActionInput = z.infer<typeof kitActionSchema>;
