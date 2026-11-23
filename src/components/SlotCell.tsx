import type { CSSProperties, PointerEvent } from 'react';
import { resolveKit, type Catalog } from '@/lib/catalog';
import type { SlotDTO } from '@/lib/types';

type Props = {
  slot: SlotDTO;
  catalog: Catalog;
  onSelect: (s: SlotDTO) => void;
  onDragStart?: (s: SlotDTO, e: PointerEvent<HTMLButtonElement>) => void;
  className?: string;
  style?: CSSProperties;
};

export default function SlotCell({ slot, catalog, onSelect, onDragStart, className = '', style }: Props) {
  const kit = slot.kit;
  const state = !kit ? 'empty' : kit.status === 'SERVICEABLE' ? 'ok' : 'bad';
  // Waiting-for-repair squares take their catalog group's color; unknown part numbers keep the red.
  const resolved = kit ? resolveKit(catalog, kit.sku) : null;
  const group = state === 'bad' ? resolved?.group : undefined;
  const name = resolved?.name;
  const label = kit
    ? `עמדה ${slot.code}, ${kit.status === 'SERVICEABLE' ? 'שמיש' : 'ממתין לתיקון'}${name ? `, ${name}` : ''}, מספר סידורי ${kit.serial}${kit.note ? ', יש הערה' : ''}`
    : `עמדה ${slot.code}, פנויה`;
  const groupStyle = group ? ({ ...style, '--g-fill': group.fill, '--g-ink': group.ink } as CSSProperties) : style;

  return (
    <button
      className={`cell ${state}${group ? ' grouped' : ''} ${className}`}
      style={groupStyle}
      data-slot-id={slot.id}
      data-group={group?.id}
      onClick={() => onSelect(slot)}
      onPointerDown={kit && onDragStart ? (e) => onDragStart(slot, e) : undefined}
      aria-label={label}
      title={kit ? `${slot.code} · ${kit.serial} · ${name ?? kit.sku}${kit.note ? `\nהערה: ${kit.note}` : ''}` : `${slot.code} · עמדה פנויה`}
    >
      <span className="cell-face">
        <span className="cell-tag">
          {slot.row}-{slot.col}
        </span>
        {kit?.note && <span className="cell-note-dot" aria-hidden />}
        {kit && (
          <>
            <span className="cell-serial" dir="ltr">
              {kit.serial}
            </span>
            <span className="cell-sku" dir="ltr">
              {name ?? kit.sku}
            </span>
          </>
        )}
      </span>
    </button>
  );
}
