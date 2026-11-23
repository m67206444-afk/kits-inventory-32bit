import { z } from 'zod';
import bundled from '../../data/kits-catalog/catalog.json';

/*
 * Kit catalog: part number (מסח"א / מק"ט) -> kit name, group and color.
 * The editable copy lives next to the program in data/kits-catalog/catalog.json; a copy is also bundled into
 * the build, so the app still colors squares when that file is missing or broken.
 * This module is browser-safe; reading the file from disk is in catalog.server.ts.
 */

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'צבע חייב להיות בפורמט #RRGGBB');

const groupSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  colorName: z.string().min(1),
  colorLabel: z.string().min(1),
  fill: hex,
  ink: hex,
  kits: z.array(z.object({ partNumber: z.string().regex(/^\d{4,20}$/), name: z.string().min(1) })).min(1),
});

const catalogSchema = z
  .object({ version: z.literal(1), description: z.string().optional(), groups: z.array(groupSchema).min(1) })
  .superRefine((c, ctx) => {
    const seen = new Set<string>();
    for (const g of c.groups)
      for (const k of g.kits) {
        if (seen.has(k.partNumber)) ctx.addIssue({ code: 'custom', message: `מסח"א כפול בקטלוג: ${k.partNumber}` });
        seen.add(k.partNumber);
      }
  });

export type Catalog = z.infer<typeof catalogSchema>;
export type CatalogGroup = Catalog['groups'][number];
export type ResolvedKit = { partNumber: string; name: string; group: CatalogGroup };

export function parseCatalog(data: unknown): Catalog {
  return catalogSchema.parse(data);
}

export const BUNDLED_CATALOG: Catalog = parseCatalog(bundled);

/** Digits only, so "6393-70535", " 639370535 " and 'מסח"א 639370535' all match. */
export function normalizePartNumber(input: string): string {
  return input.replace(/\D/g, '');
}

export function resolveKit(catalog: Catalog, sku: string | null | undefined): ResolvedKit | null {
  const pn = normalizePartNumber(sku ?? '');
  if (!pn) return null;
  for (const group of catalog.groups) {
    const kit = group.kits.find((k) => k.partNumber === pn);
    if (kit) return { partNumber: kit.partNumber, name: kit.name, group };
  }
  return null;
}

function luminance(color: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(color.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two #RRGGBB colors. */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
