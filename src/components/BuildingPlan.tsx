import type { CSSProperties } from 'react';
import { AREA_LABELS } from '@/lib/labels';
import type { SlotDTO } from '@/lib/types';
import SlotCell from './SlotCell';

/*
 * Floor plan of the building, traced from the drawing.
 * Coordinates are drawing units: one kit square is CELL_W × CELL_H units, and the CSS variables
 * --u / --v convert units to pixels from the existing square size (--w × --h), so the squares keep
 * their size and every wall, door and fixture keeps its position relative to them.
 */
const CELL_W = 5.7;
const CELL_H = 6.5;
const PLAN_W = 232;
const PLAN_H = 284;

const X = (n: number) => `calc(var(--u) * ${n})`;
const Y = (n: number) => `calc(var(--v) * ${n})`;

type Anchor = { left?: number; right?: number; top?: number; bottom?: number };

/** Where each kit area sits in the drawing; areas grow away from the wall they are anchored to. */
const AREA_ANCHORS: Record<string, Anchor> = {
  S: { right: 186.5, top: 17.5 },
  U: { left: 127.5, top: 17.5 },
  U2: { left: 142, bottom: 280 },
  U3: { left: 34.5, bottom: 280 },
};

type Fixture = { x: number; y: number; w: number; h: number; label: string; vertical?: boolean };

const FIXTURES: Fixture[] = [
  { x: 80, y: 115, w: 14, h: 9, label: 'חומ״ס' },
  { x: 104, y: 115, w: 22, h: 11, label: 'שולחן עבודה של רבנו' },
  { x: 72, y: 152, w: 17, h: 15, label: 'ארון סל״ס' },
  { x: 92, y: 152, w: 43, h: 14, label: 'עמדת הדרכה' },
  { x: 170, y: 167, w: 15, h: 112, label: 'חלקי חילוף', vertical: true },
  { x: 80, y: 269, w: 56, h: 12, label: 'צב״ד' },
];

type Props = { slots: SlotDTO[]; canOperate: boolean; onSelect: (slot: SlotDTO) => void };

function areaBox(anchor: Anchor, cols: number, rows: number) {
  const w = cols * CELL_W;
  const h = rows * CELL_H;
  const left = anchor.left ?? (anchor.right ?? 0) - w;
  const top = anchor.top ?? (anchor.bottom ?? 0) - h;
  return { left, top, w, h };
}

function Area({ area, slots, canOperate, onSelect }: { area: string } & Props) {
  const anchor = AREA_ANCHORS[area];
  if (!anchor || slots.length === 0) return null;
  const cols = Math.max(...slots.map((s) => s.col));
  const rows = Math.max(...slots.map((s) => s.row));
  const box = areaBox(anchor, cols, rows);
  const used = slots.filter((s) => s.kit).length;
  const paired = slots.some((s) => s.pairIndex !== null);
  const tagAbove = box.top > 20;

  const gridStyle: CSSProperties = {
    left: X(box.left),
    top: Y(box.top),
    gridTemplateColumns: `repeat(${cols}, var(--w))`,
    gridTemplateRows: `repeat(${rows}, var(--h))`,
  };

  return (
    <>
      <div
        className={`plan-area-tag area-${area}`}
        style={{ left: X(box.left + box.w / 2), top: tagAbove ? Y(box.top - 1.2) : Y(6) }}
        aria-hidden
      >
        {AREA_LABELS[area] ?? area} <span>{used}/{slots.length}</span>
      </div>
      <section className={`plan-area area-${area}${paired ? ' paired' : ''}`} style={gridStyle} aria-label={AREA_LABELS[area] ?? area}>
        {slots.map((slot) => (
          <SlotCell
            key={slot.id}
            slot={slot}
            canOperate={canOperate}
            onSelect={onSelect}
            className={paired && slot.col % 2 === 0 && slot.col < cols ? 'pair-split' : ''}
            style={{ gridColumn: cols - slot.col + 1, gridRow: slot.row }}
          />
        ))}
      </section>
    </>
  );
}

export default function BuildingPlan({ slots, canOperate, onSelect }: Props) {
  const byArea = new Map<string, SlotDTO[]>();
  for (const s of slots) byArea.set(s.area, [...(byArea.get(s.area) ?? []), s]);
  const u3 = byArea.get('U3');
  const u3Top = u3 ? 280 - Math.max(...u3.map((s) => s.row)) * CELL_H : 215;

  return (
    <div className="plan" style={{ width: X(PLAN_W), height: Y(PLAN_H) }}>
      <svg className="plan-lines" viewBox={`0 0 ${PLAN_W} ${PLAN_H}`} preserveAspectRatio="none" aria-hidden>
        <g className="wall">
          <path d="M5 0 V117 H0" />
          <path d="M5 16 H188" />
          <path d="M188 16 V120 M188 151 V282" />
          <path d={`M33 282 H189 M33 ${u3Top} V282`} />
          <path d="M46 16 V113 H59" />
          <path d="M80 113 H127.5 V16" />
          <path d="M0 220 H18 M5 197 V220" />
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

      <div className="plan-room" style={{ left: X(5), top: Y(16), width: X(41), height: Y(97) }}>
        מחסן
      </div>
      <div className="plan-room big" style={{ left: X(46), top: Y(16), width: X(81.5), height: Y(97) }}>
        חדר המתנה
      </div>
      {FIXTURES.map((f) => (
        <div
          key={f.label}
          className={`plan-fixture${f.vertical ? ' vertical' : ''}`}
          style={{ left: X(f.x), top: Y(f.y), width: X(f.w), height: Y(f.h) }}
        >
          <span>{f.label}</span>
        </div>
      ))}
      <div className="plan-entry-label" style={{ left: X(214), top: Y(140) }}>
        כניסה
      </div>

      {[...byArea.keys()].map((area) => (
        <Area key={area} area={area} slots={byArea.get(area)!} canOperate={canOperate} onSelect={onSelect} />
      ))}
    </div>
  );
}
