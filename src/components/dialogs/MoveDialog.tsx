'use client';

import { FormEvent, useState } from 'react';
import { api } from '@/lib/client';
import type { KitDTO, SlotDTO } from '@/lib/types';
import Modal from '../Modal';
import { useSubmit } from '../useSubmit';
import SlotSelect from './SlotSelect';

type Props = { kit: KitDTO; freeSlots: SlotDTO[]; onClose: () => void; onDone: (msg: string) => void };

export default function MoveDialog({ kit, freeSlots, onClose, onDone }: Props) {
  const [slotId, setSlotId] = useState('');
  const { busy, error, run } = useSubmit();

  function submit(e: FormEvent) {
    e.preventDefault();
    run(async () => {
      await api(`/api/kits/${kit.id}`, { body: { action: 'move', slotId } });
      onDone('הקיט הועבר לעמדה החדשה');
    });
  }

  return (
    <Modal title={`העברת עמדה – ${kit.serial}`} onClose={onClose}>
      <form onSubmit={submit} className="form">
        <SlotSelect slots={freeSlots} value={slotId} onChange={setSlotId} label="עמדה חדשה (באותו אזור)" />
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <footer className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>
            ביטול
          </button>
          <button className="btn primary" disabled={busy || !slotId}>
            {busy ? 'מעביר…' : 'העברה'}
          </button>
        </footer>
      </form>
    </Modal>
  );
}
