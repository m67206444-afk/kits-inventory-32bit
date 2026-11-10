'use client';

import { FormEvent, useMemo, useState } from 'react';
import { api, formatDate } from '@/lib/client';
import type { SlotDTO } from '@/lib/types';
import Modal from '../Modal';
import { useSubmit } from '../useSubmit';
import SlotSelect from './SlotSelect';

type Props = {
  faultyKits: SlotDTO[];
  freeSlots: SlotDTO[];
  initialKitId?: string;
  initialSlotId?: string;
  onClose: () => void;
  onDone: (msg: string) => void;
};

export default function TransferDialog({ faultyKits, freeSlots, initialKitId, initialSlotId, onClose, onDone }: Props) {
  const [query, setQuery] = useState('');
  const [kitId, setKitId] = useState(initialKitId ?? '');
  const [slotId, setSlotId] = useState(initialSlotId ?? '');
  const { busy, error, run } = useSubmit();

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return faultyKits;
    return faultyKits.filter((s) => s.kit && `${s.kit.serial} ${s.kit.sku}`.toLowerCase().includes(q));
  }, [faultyKits, query]);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!kitId) return;
    run(async () => {
      await api(`/api/kits/${kitId}`, { body: { action: 'repair', slotId } });
      onDone('הקיט הועבר לסטטוס שמיש');
    });
  }

  return (
    <Modal title="העברה לשמיש – סיום תיקון" onClose={onClose} wide>
      <form onSubmit={submit} className="form">
        <label className="field">
          <span>חיפוש לפי מספר סידורי או מק״ט</span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="הקלד לסינון הרשימה"
            autoFocus
            dir="ltr"
          />
        </label>

        <div className="kit-list" role="radiogroup" aria-label="קיטים ממתינים לתיקון">
          {filtered.length === 0 && <p className="list-empty">לא נמצאו קיטים ממתינים לתיקון</p>}
          {filtered.map((s) => (
            <label key={s.kit!.id} className={`kit-item${kitId === s.kit!.id ? ' selected' : ''}`}>
              <input type="radio" name="kit" checked={kitId === s.kit!.id} onChange={() => setKitId(s.kit!.id)} />
              <span className="kit-item-main">
                <strong dir="ltr">{s.kit!.serial}</strong>
                <small dir="ltr">{s.kit!.sku}</small>
              </span>
              <span className="kit-item-meta">
                עמדה {s.code} · נקלט {formatDate(s.kit!.intakeDate)}
              </span>
            </label>
          ))}
        </div>

        <SlotSelect slots={freeSlots} value={slotId} onChange={setSlotId} label="עמדה חדשה באזור השמיש" />

        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <footer className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>
            ביטול
          </button>
          <button className="btn success" disabled={busy || !kitId || !slotId}>
            {busy ? 'מעביר…' : 'אישור והעברה'}
          </button>
        </footer>
      </form>
    </Modal>
  );
}
