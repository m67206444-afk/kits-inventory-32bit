import type { SlotDTO } from '@/lib/types';
import { slotLabel } from '@/lib/labels';

type Props = {
  slots: SlotDTO[];
  value: string;
  onChange: (id: string) => void;
  label: string;
  emptyText?: string;
};

export default function SlotSelect({ slots, value, onChange, label, emptyText = 'אין עמדות פנויות' }: Props) {
  return (
    <label className="field">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} required disabled={slots.length === 0}>
        <option value="">{slots.length ? 'בחר עמדה…' : emptyText}</option>
        {slots.map((s) => (
          <option key={s.id} value={s.id}>
            {slotLabel(s)}
          </option>
        ))}
      </select>
    </label>
  );
}
