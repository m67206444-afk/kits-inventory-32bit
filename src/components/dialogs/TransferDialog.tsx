'use client';

import { FormEvent, useMemo, useState } from 'react';
import { api, formatDate } from '@/lib/client';
import { resolveKit, type Catalog } from '@/lib/catalog';
import type { SlotDTO } from '@/lib/types';
import Modal from '../Modal';
import KitIdentity from '../KitIdentity';
import { useSubmit } from '../useSubmit';
import NoteField from './NoteField';
import SlotSelect from './SlotSelect';

type Props = {
  faultyKits: SlotDTO[];
  freeSlots: SlotDTO[];
  catalog: Catalog;
  initialKitId?: string;
  initialSlotId?: string;
  onClose: () => void;
  onDone: (msg: string) => void;
};

export default function TransferDialog({ faultyKits, freeSlots, catalog, initialKitId, initialSlotId, onClose, onDone }: Props) {
  const [query, setQuery] = useState('');
  const [kitId, setKitId] = useState(initialKitId ?? '');
  const [slotId, setSlotId] = useState(initialSlotId ?? '');
  const [note, setNote] = useState(() => faultyKits.find((s) => s.kit?.id === initialKitId)?.kit?.note ?? '');
  const { busy, error, run } = useSubmit();

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return faultyKits;
    return faultyKits.filter((s) => {
      if (!s.kit) return false;
      const name = resolveKit(catalog, s.kit.sku)?.name ?? '';
      return `${s.kit.serial} ${s.kit.sku} ${name} ${s.kit.note ?? ''}`.toLowerCase().includes(q);
    });
  }, [faultyKits, catalog, query]);

  function choose(s: SlotDTO) {
    setKitId(s.kit!.id);
    setNote(s.kit!.note ?? '');
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!kitId) return;
    run(async () => {
      await api(`/api/kits/${kitId}`, { body: { action: 'repair', slotId, note } });
      onDone('הקיט הועבר לסטטוס שמיש');
    });
  }

  return (
    <Modal title="העברה לשמיש – סיום תיקון" onClose={onClose} wide>
      <form onSubmit={submit} className="form">
        <label className="field">
          <span>חיפוש לפי מספר סידורי, מסח״א או שם קיט</span>
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="הקלד לסינון הרשימה" autoFocus dir="ltr" />
        </label>

        <div className="kit-list" role="radiogroup" aria-label="קיטים ממתינים לתיקון">
          {filtered.length === 0 && <p className="list-empty">לא נמצאו קיטים ממתינים לתיקון</p>}
          {filtered.map((s) => (
            <label key={s.kit!.id} className={`kit-item${kitId === s.kit!.id ? ' selected' : ''}`}>
              <input type="radio" name="kit" checked={kitId === s.kit!.id} onChange={() => choose(s)} />
              <span className="kit-item-main">
                <strong dir="ltr">{s.kit!.serial}</strong>
                <KitIdentity catalog={catalog} sku={s.kit!.sku} unknownText={s.kit!.sku} />
              </span>
              <span className="kit-item-meta">
                עמדה {s.code} · נקלט {formatDate(s.kit!.intakeDate)}
                {s.kit!.note ? ` · הערה: ${s.kit!.note}` : ''}
              </span>
            </label>
          ))}
        </div>

        <SlotSelect slots={freeSlots} value={slotId} onChange={setSlotId} label="עמדה חדשה באזור השמיש" />
        <NoteField value={note} onChange={setNote} />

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
