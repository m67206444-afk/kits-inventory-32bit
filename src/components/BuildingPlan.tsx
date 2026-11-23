import type { CSSProperties, PointerEvent } from 'react';
import type { Catalog } from '@/lib/catalog';
import { AREA_LABELS } from '@/lib/labels';
import { AREA_ANCHORS, CELL_H, PLAN_H, PLAN_W, areaBox } from '@/lib/plan';
import type { SlotDTO } from '@/lib/types';
import { ZONES, zoneBox, zoneOfArea } from '@/lib/zones';
import SlotCell from './SlotCell';

/*
 * Floor plan of the building, traced from the drawing. Geometry lives in lib/plan.ts and is unchanged:
 * the CSS variables --u / --v convert drawing units to pixels from the existing square size (--w × --h).
 */
const X = (n: number) => `calc(var(--u) * ${n})`;
const Y = (n: number) => `calc(var(--v) * ${n})`;

/** Margin (drawing units) around a zone's areas that still counts as "inside the zone" for a click. */
export const ZONE_PAD = 3;

type Fixture = { x: number; y: number; w: number; h: number; label: string; vertical?: boolean };

const FIXTURES: Fixture[] = [
  { x: 80, y: 115, w: 14, h: 9, label: 'חומ״ס' },
  { x: 104, y: 115, w: 22, h: 11, label: 'שולחן עבודה של רבנו' },
  { x: 72, y: 152, w: 17, h: 15, label: 'ארון כלים' },
  { x: 92, y: 152, w: 43, h: 14, label: 'עמדת עבודת תחזוקה' },
  { x: 170, y: 167, w: 15, h: 112, label: 'חלקי חילוף', vertical: true },
  { x: 80, y: 269, w: 56, h: 12, label: 'צב״ד' },
];

type Props = {
  slots: SlotDTO[];
  catalog: Catalog;
  focusZone: string | null;
  onSelect: (slot: SlotDTO) => void;
  onDragStart?: (slot: SlotDTO, e: PointerEvent<HTMLButtonElement>) => void;
  onFocusZone: (zoneId: string) => void;
};

/** Order the area trays rise in during the opening animation (non-uniform, shrinking gaps). */
const AREA_ENTER_DELAY: Record<string, number> = { S: 0, U: 70, U2: 120, U3: 155 };

function Area({ area, slots, catalog, focusZone, onSelect, onDragStart, onFocusZone }: { area: string } & Props) {
  const anchor = AREA_ANCHORS[area];
  if (!anchor || slots.length === 0) return null;
  const cols = Math.max(...slots.map((s) => s.col));
  const rows = Math.max(...slots.map((s) => s.row));
  const box = areaBox(anchor, cols, rows);
  const used = slots.filter((s) => s.kit).length;
  const paired = slots.some((s) => s.pairIndex !== null);
  const tagAbove = box.top > 20;
  const zone = zoneOfArea(area);
  const hidden = focusZone !== null && zone?.id !== focusZone;
  const enter = { '--enter-delay': `${AREA_ENTER_DELAY[area] ?? 180}ms` } as CSSProperties;

  const gridStyle: CSSProperties = {
    ...enter,
    left: X(box.left),
    top: Y(box.top),
    gridTemplateColumns: `repeat(${cols}, var(--w))`,
    gridTemplateRows: `repeat(${rows}, var(--h))`,
  };

  return (
    <>
      <button
        type="button"
        className={`plan-area-tag area-${area}${hidden ? ' dim' : ''}`}
        style={{ ...enter, left: X(box.left + box.w / 2), top: tagAbove ? Y(box.top - 1.2) : Y(6) }}
        onClick={() => zone && onFocusZone(zone.id)}
        disabled={!zone || focusZone === zone.id}
        tabIndex={hidden ? -1 : 0}
        aria-label={zone ? `התמקדות ב${zone.label}` : undefined}
        title={zone && focusZone !== zone.id ? 'לחץ להתמקדות באזור' : undefined}
      >
        {AREA_LABELS[area] ?? area} <span>{used}/{slots.length}</span>
        {zone && focusZone !== zone.id && (
          <i className="tag-focus" aria-hidden>
            ⌕
          </i>
        )}
      </button>
      <section
        className={`plan-area area-${area}${paired ? ' paired' : ''}${hidden ? ' dim' : ''}`}
        style={gridStyle}
        aria-label={AREA_LABELS[area] ?? area}
        aria-hidden={hidden || undefined}
        inert={hidden || undefined}
      >
        {slots.map((slot) => (
          <SlotCell
            key={slot.id}
            slot={slot}
            catalog={catalog}
            onSelect={onSelect}
            onDragStart={onDragStart}
            className={paired ? (slot.col % 2 === 1 ? 'pair-a' : 'pair-b') : ''}
            style={{ gridColumn: cols - slot.col + 1, gridRow: slot.row }}
          />
        ))}
      </section>
    </>
  );
}

export default function BuildingPlan(props: Props) {
  const { slots, focusZone, onFocusZone } = props;
  const byArea = new Map<string, SlotDTO[]>();
  for (const s of slots) byArea.set(s.area, [...(byArea.get(s.area) ?? []), s]);
  const u3 = byArea.get('U3');
  const u3Top = u3 ? 280 - Math.max(...u3.map((s) => s.row)) * CELL_H : 215;
  const dim = focusZone !== null ? ' dim' : '';

  return (
    <div className={`plan${focusZone ? ' focusing' : ''}`} style={{ width: X(PLAN_W), height: Y(PLAN_H) }}>
      <svg className={`plan-lines${dim}`} viewBox={`0 0 ${PLAN_W} ${PLAN_H}`} preserveAspectRatio="none" aria-hidden>
        <g className="wall">
          <path pathLength={1} d="M5 0 V117 H0" />
          <path pathLength={1} d="M5 16 H188" />
          <path pathLength={1} d="M188 16 V120 M188 151 V282" />
          <path pathLength={1} d={`M33 282 H189 M33 ${u3Top} V282`} />
          <path pathLength={1} d="M46 16 V113 H59" />
          <path pathLength={1} d="M80 113 H127.5 V16" />
          <path pathLength={1} d="M0 220 H18 M5 197 V220" />
        </g>
        <g className="thin">
          <path d="M30 115 H46" />
          <path d="M30 115 V138" />
          <path d="M7 115 A23 23 0 0 0 30 138" />
          <path d="M156 151 H188" />
          <path d="M156 151 A32 31 0 0 1 188 120" />
          <rect x="120" y="126" width="7.5" height="8" />
          {FIXTURES.map((f) => (
            <rect key={f.label} x={f.x} y={f.y} width={f.w} height={f.h} />
          ))}
        </g>
        <g className="entry">
          <path d="M228 135.5 H202" />
          <path d="M207 131 L201 135.5 L207 140" />
        </g>
      </svg>

      {/* Clicking the floor of a zone (not a square) focuses the view on that zone. */}
      {focusZone === null &&
        ZONES.map((z) => {
          const b = zoneBox(z.id, slots, ZONE_PAD);
          if (!b) return null;
          return (
            <div
              key={z.id}
              className="plan-zone-hit"
              data-zone={z.id}
              style={{ left: X(b.left), top: Y(b.top), width: X(b.w), height: Y(b.h) }}
              onClick={() => onFocusZone(z.id)}
              title={`לחץ להתמקדות: ${z.label}`}
              aria-hidden
            />
          );
        })}

      <div className={`plan-room${dim}`} style={{ left: X(5), top: Y(16), width: X(41), height: Y(97) }}>
        מחסן
      </div>
      <div className={`plan-room big${dim}`} style={{ left: X(46), top: Y(16), width: X(81.5), height: Y(97) }}>
        חדר המתנה
      </div>
      {FIXTURES.map((f) => (
        <div
          key={f.label}
          className={`plan-fixture${f.vertical ? ' vertical' : ''}${dim}`}
          style={{ left: X(f.x), top: Y(f.y), width: X(f.w), height: Y(f.h) }}
        >
          <span>{f.label}</span>
        </div>
      ))}
      <div className={`plan-entry-label${dim}`} style={{ left: X(214), top: Y(140) }}>
        כניסה
      </div>

      {[...byArea.keys()].map((area) => (
        <Area key={area} area={area} {...props} slots={byArea.get(area)!} />
      ))}
    </div>
  );
}
