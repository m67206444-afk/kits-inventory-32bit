import type { CSSProperties } from 'react';
import { resolveKit, type Catalog } from '@/lib/catalog';

/** Kit name + color group for a part number, as a small raised swatch and label. */
export default function KitIdentity({ catalog, sku, unknownText = 'לא נמצא בקטלוג' }: { catalog: Catalog; sku: string; unknownText?: string }) {
  const hit = resolveKit(catalog, sku);
  if (!hit) return <span className="kit-identity unknown">{unknownText}</span>;
  return (
    <span className="kit-identity" style={{ '--g-fill': hit.group.fill, '--g-ink': hit.group.ink } as CSSProperties}>
      <i className="swatch" aria-hidden />
      <strong dir="ltr">{hit.name}</strong>
      <span className="muted">
        · {hit.group.colorLabel} ({hit.group.label})
      </span>
    </span>
  );
}
