'use client';

import { useEffect, useState } from 'react';
import { api, formatDate } from '@/lib/client';
import { EVENT_LABELS, ZONE_LABELS } from '@/lib/labels';
import type { KitEventDTO, SlotDTO } from '@/lib/types';
import Modal from '../Modal';
import { useSubmit } from '../useSubmit';

type Props = {
  slot: SlotDTO;
  canOperate: boolean;
  onClose: () => void;
  onDone: (msg: string) => void;
  onTransfer: () => void;
  onFault: () => void;
  onMove: () => void;
};

export default function SlotDialog({ slot, canOperate, onClose, onDone, onTransfer, onFault, onMove }: Props) {
  const kit = slot.kit!;
  const [events, setEvents] = useState<KitEventDTO[] | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const { busy, error, run } = useSubmit();

  useEffect(() => {
    let alive = true;
    api<{ events: KitEventDTO[] }>(`/api/kits/${kit.id}`)
      .then((d) => alive && setEvents(d.events))
      .catch(() => alive && setEvents([]));
    return () => {
      alive = false;
    };
  }, [kit.id]);

  const remove = () =>
    run(async () => {
      await api(`/api/kits/${kit.id}`, { body: { action: 'remove' } });
      onDone('הקיט הוסר מהמערכת');
    });

  const faulty = kit.status === 'UNSERVICEABLE';

  return (
    <Modal title={`עמדה ${slot.code}`} onClose={onClose} wide>
      <div className="kit-head">
        <span className={`status-pill ${faulty ? 'bad' : 'ok'}`}>{faulty ? 'ממתין לתיקון' : 'שמיש'}</span>
        <span className="muted">אזור {ZONE_LABELS[slot.zone]}</span>
      </div>

      <dl className="details">
        <div>
          <dt>מספר סידורי</dt>
          <dd dir="ltr">{kit.serial}</dd>
        </div>
        <div>
          <dt>מק״ט</dt>
          <dd dir="ltr">{kit.sku}</dd>
        </div>
        <div>
          <dt>{faulty ? 'תאריך כניסה' : 'שמיש מאז'}</dt>
          <dd>{formatDate(kit.intakeDate)}</dd>
        </div>
        {faulty && (
          <div className="full">
            <dt>תיאור התקלה</dt>
            <dd>{kit.faultDescription}</dd>
          </div>
        )}
      </dl>

      {canOperate && !confirmRemove && (
        <div className="action-row">
          {faulty ? (
            <button className="btn success" onClick={onTransfer}>
              העברה לשמיש
            </button>
          ) : (
            <button className="btn danger" onClick={onFault}>
              דיווח תקלה
            </button>
          )}
          <button className="btn" onClick={onMove}>
            העברת עמדה
          </button>
          <button className="btn ghost-danger" onClick={() => setConfirmRemove(true)}>
            הסרה מהמערכת
          </button>
        </div>
      )}

      {canOperate && confirmRemove && (
        <div className="confirm-box">
          <p>להסיר את הקיט {kit.serial} מהמערכת? העמדה תתפנה, וההיסטוריה תישמר.</p>
          <div className="action-row">
            <button className="btn danger" onClick={remove} disabled={busy}>
              {busy ? 'מסיר…' : 'כן, הסר'}
            </button>
            <button className="btn" onClick={() => setConfirmRemove(false)}>
              ביטול
            </button>
          </div>
        </div>
      )}

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      <h3 className="section-title">היסטוריה</h3>
      {events === null ? (
        <p className="muted">טוען…</p>
      ) : events.length === 0 ? (
        <p className="muted">אין אירועים</p>
      ) : (
        <ul className="timeline">
          {events.map((ev) => (
            <li key={ev.id}>
              <strong>{EVENT_LABELS[ev.type]}</strong>
              <span>
                {ev.fromSlot && ev.toSlot ? `${ev.fromSlot} ← ${ev.toSlot}` : ev.toSlot ?? ev.fromSlot ?? ''}
                {ev.note ? ` · ${ev.note}` : ''}
              </span>
              <small>
                {ev.user} · {formatDate(ev.createdAt)}
              </small>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
