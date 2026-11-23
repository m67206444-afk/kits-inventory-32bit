'use client';

import { api } from '@/lib/client';
import type { SlotDTO } from '@/lib/types';
import Modal from '../Modal';
import { useSubmit } from '../useSubmit';

type Props = { from: SlotDTO; to: SlotDTO; onClose: () => void; onDone: (msg: string) => void };

/** Asked when a kit is dropped on an occupied square in the same zone: nothing changes until the user confirms. */
export default function SwapDialog({ from, to, onClose, onDone }: Props) {
  const { busy, error, run } = useSubmit();
  const confirm = () =>
    run(async () => {
      await api(`/api/kits/${from.kit!.id}`, { body: { action: 'swap', otherKitId: to.kit!.id } });
      onDone(`הקיטים הוחלפו: ${from.code} ⇄ ${to.code}`);
    });

  return (
    <Modal title="העמדה תפוסה – להחליף מקומות?" onClose={onClose}>
      <p className="swap-text">
        בעמדה <bdi dir="ltr">{to.code}</bdi> כבר נמצא הקיט <bdi dir="ltr">{to.kit!.serial}</bdi>.
        <br />
        להחליף בינו לבין הקיט <bdi dir="ltr">{from.kit!.serial}</bdi> (מעמדה <bdi dir="ltr">{from.code}</bdi>)?
      </p>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <footer className="modal-actions">
        <button className="btn primary" onClick={confirm} disabled={busy} autoFocus>
          {busy ? 'מחליף…' : 'כן, החלף מקומות'}
        </button>
        <button className="btn" onClick={onClose}>
          ביטול
        </button>
      </footer>
    </Modal>
  );
}
