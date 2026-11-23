'use client';

import { FormEvent, useState } from 'react';
import { api } from '@/lib/client';
import { normalizePartNumber, resolveKit, type Catalog } from '@/lib/catalog';
import type { SlotDTO } from '@/lib/types';
import Modal from '../Modal';
import KitIdentity from '../KitIdentity';
import { useSubmit } from '../useSubmit';
import NoteField from './NoteField';
import SlotSelect from './SlotSelect';

type Props = { freeSlots: SlotDTO[]; catalog: Catalog; initialSlotId?: string; onClose: () => void; onDone: (msg: string) => void };

export default function IntakeDialog({ freeSlots, catalog, initialSlotId, onClose, onDone }: Props) {
  const [sku, setSku] = useState('');
  const [serial, setSerial] = useState('');
  const [slotId, setSlotId] = useState(initialSlotId ?? '');
  const [fault, setFault] = useState('');
  const [note, setNote] = useState('');
  const { busy, error, run } = useSubmit();
  const typed = normalizePartNumber(sku).length > 0;
  const hit = resolveKit(catalog, sku);

  function submit(e: FormEvent) {
    e.preventDefault();
    run(async () => {
      // A part number found in the catalog is saved in its canonical digits-only form.
      await api('/api/kits', { body: { sku: hit ? hit.partNumber : sku, serial, slotId, faultDescription: fault, note } });
      onDone(hit ? `הקיט נקלט – ${hit.name} (${hit.group.colorLabel})` : 'הקיט נקלט בהצלחה');
    });
  }

  return (
    <Modal title="קליטת קיט לא שמיש" onClose={onClose}>
      <form onSubmit={submit} className="form">
        <div className="row-2">
          <label className="field">
            <span>מסח״א / מק״ט</span>
            <input value={sku} onChange={(e) => setSku(e.target.value)} maxLength={64} required autoFocus dir="ltr" inputMode="numeric" />
          </label>
          <label className="field">
            <span>מספר סידורי</span>
            <input value={serial} onChange={(e) => setSerial(e.target.value)} maxLength={64} required dir="ltr" />
          </label>
        </div>
        <div className={`resolve-card${typed ? ' shown' : ''}${hit ? ' hit' : ''}`} aria-live="polite">
          {typed && <KitIdentity catalog={catalog} sku={sku} unknownText="מסח״א לא נמצא בקטלוג – הריבוע יסומן באדום" />}
        </div>
        <SlotSelect slots={freeSlots} value={slotId} onChange={setSlotId} label="מיקום (עמדה פנויה)" />
        <label className="field">
          <span>תיאור התקלה</span>
          <textarea value={fault} onChange={(e) => setFault(e.target.value)} rows={3} maxLength={1000} required />
        </label>
        <NoteField value={note} onChange={setNote} />
        <p className="hint">תאריך הכניסה נרשם אוטומטית.</p>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <footer className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>
            ביטול
          </button>
          <button className="btn danger" disabled={busy}>
            {busy ? 'שומר…' : 'קליטה'}
          </button>
        </footer>
      </form>
    </Modal>
  );
}
