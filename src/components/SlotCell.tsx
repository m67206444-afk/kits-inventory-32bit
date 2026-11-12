import type { CSSProperties } from 'react';
import type { SlotDTO } from '@/lib/types';

type Props = {
  slot: SlotDTO;
  canOperate: boolean;
  onSelect: (s: SlotDTO) => void;
  className?: string;
  style?: CSSProperties;
};

export default function SlotCell({ slot, canOperate, onSelect, className = '', style }: Props) {
  const kit = slot.kit;
  const state = !kit ? 'empty' : kit.status === 'SERVICEABLE' ? 'ok' : 'bad';
  const label = kit
    ? `עמדה ${slot.code}, ${kit.status === 'SERVICEABLE' ? 'שמיש' : 'ממתין לתיקון'}, מספר סידורי ${kit.serial}`
    : `עמדה ${slot.code}, פנויה`;
  return (
    <button
      className={`cell ${state} ${className}`}
      style={style}
      onClick={() => onSelect(slot)}
      disabled={!kit && !canOperate}
      aria-label={label}
      title={kit ? `${slot.code} · ${kit.serial} · ${kit.sku}` : `${slot.code} · עמדה פנויה`}
    >
      <span className="cell-tag">
        {slot.row}-{slot.col}
      </span>
      {kit && (
        <>
          <span className="cell-serial" dir="ltr">
            {kit.serial}
          </span>
          <span className="cell-sku" dir="ltr">
            {kit.sku}
          </span>
        </>
      )}
    </button>
  );
}
