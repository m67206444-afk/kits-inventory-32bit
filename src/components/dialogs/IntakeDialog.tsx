'use client';

import { FormEvent, useState } from 'react';
import { api } from '@/lib/client';
import type { SlotDTO } from '@/lib/types';
import Modal from '../Modal';
import { useSubmit } from '../useSubmit';
import SlotSelect from './SlotSelect';

type Props = { freeSlots: SlotDTO[]; initialSlotId?: string; onClose: () => void; onDone: (msg: string) => void };

export default function IntakeDialog({ freeSlots, initialSlotId, onClose, onDone }: Props) {
  const [sku, setSku] = useState('');
  const [serial, setSerial] = useState('');
  const [slotId, setSlotId] = useState(initialSlotId ?? '');
  const [fault, setFault] = useState('');
  const { busy, error, run } = useSubmit();

  function submit(e: FormEvent) {
    e.preventDefault();
    run(async () => {
      await api('/api/kits', { body: { sku, serial, slotId, faultDescription: fault } });
      onDone('הקיט נקלט בהצלחה');
    });
  }

  return (
    <Modal title="קליטת קיט לא שמיש" onClose={onClose}>
      <form onSubmit={submit} className="form">
        <div className="row-2">
          <label className="field">
            <span>מק״ט</span>
            <input value={sku} onChange={(e) => setSku(e.target.value)} maxLength={64} required autoFocus dir="ltr" />
          </label>
          <label className="field">
            <span>מספר סידורי</span>
            <input value={serial} onChange={(e) => setSerial(e.target.value)} maxLength={64} required dir="ltr" />
          </label>
        </div>
        <SlotSelect slots={freeSlots} value={slotId} onChange={setSlotId} label="מיקום (עמדה פנויה)" />
        <label className="field">
          <span>תיאור התקלה</span>
          <textarea value={fault} onChange={(e) => setFault(e.target.value)} rows={3} maxLength={1000} required />
        </label>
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
