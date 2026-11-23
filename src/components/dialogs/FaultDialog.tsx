'use client';

import { FormEvent, useState } from 'react';
import { api } from '@/lib/client';
import type { KitDTO, SlotDTO } from '@/lib/types';
import Modal from '../Modal';
import { useSubmit } from '../useSubmit';
import NoteField from './NoteField';
import SlotSelect from './SlotSelect';

type Props = { kit: KitDTO; freeSlots: SlotDTO[]; initialSlotId?: string; onClose: () => void; onDone: (msg: string) => void };

export default function FaultDialog({ kit, freeSlots, initialSlotId, onClose, onDone }: Props) {
  const [slotId, setSlotId] = useState(initialSlotId ?? '');
  const [fault, setFault] = useState('');
  const [note, setNote] = useState(kit.note ?? '');
  const { busy, error, run } = useSubmit();

  function submit(e: FormEvent) {
    e.preventDefault();
    run(async () => {
      await api(`/api/kits/${kit.id}`, { body: { action: 'fault', slotId, faultDescription: fault, note } });
      onDone('הקיט סומן כלא שמיש');
    });
  }

  return (
    <Modal title={`דיווח תקלה – ${kit.serial}`} onClose={onClose}>
      <form onSubmit={submit} className="form">
        <SlotSelect slots={freeSlots} value={slotId} onChange={setSlotId} label="עמדה באזור הממתין לתיקון" />
        <label className="field">
          <span>תיאור התקלה</span>
          <textarea value={fault} onChange={(e) => setFault(e.target.value)} rows={3} maxLength={1000} required autoFocus />
        </label>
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
          <button className="btn danger" disabled={busy || !slotId}>
            {busy ? 'שומר…' : 'דיווח תקלה'}
          </button>
        </footer>
      </form>
    </Modal>
  );
}
