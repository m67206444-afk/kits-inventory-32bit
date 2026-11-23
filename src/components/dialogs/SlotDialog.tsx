'use client';

import { useEffect, useState } from 'react';
import { api, formatDate } from '@/lib/client';
import type { Catalog } from '@/lib/catalog';
import { EVENT_LABELS, ZONE_LABELS } from '@/lib/labels';
import type { KitEventDTO, SlotDTO } from '@/lib/types';
import Modal from '../Modal';
import KitIdentity from '../KitIdentity';
import { useSubmit } from '../useSubmit';
import NoteField from './NoteField';

type Props = {
  slot: SlotDTO;
  catalog: Catalog;
  onClose: () => void;
  onDone: (msg: string) => void;
  onTransfer: () => void;
  onFault: () => void;
  onMove: () => void;
};

type Confirm = null | 'remove' | 'pack';

export default function SlotDialog({ slot, catalog, onClose, onDone, onTransfer, onFault, onMove }: Props) {
  const kit = slot.kit!;
  const [events, setEvents] = useState<KitEventDTO[] | null>(null);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [editingNote, setEditingNote] = useState(false);
  const [note, setNote] = useState(kit.note ?? '');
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

  const pack = () =>
    run(async () => {
      await api(`/api/kits/${kit.id}`, { body: { action: 'pack' } });
      onDone(`הקיט ${kit.serial} נארז לפינוי ונרשם ברשימת "נארז לפינוי"`);
    });

  const saveNote = () =>
    run(async () => {
      await api(`/api/kits/${kit.id}`, { body: { action: 'note', note } });
      onDone(note.trim() ? 'ההערה נשמרה' : 'ההערה נמחקה');
    });

  const faulty = kit.status === 'UNSERVICEABLE';

  return (
    <Modal title={`עמדה ${slot.code}`} onClose={onClose} wide>
      <div className="kit-head">
        <span className={`status-pill ${faulty ? 'bad' : 'ok'}`}>{faulty ? 'ממתין לתיקון' : 'שמיש'}</span>
        <KitIdentity catalog={catalog} sku={kit.sku} unknownText="מסח״א לא בקטלוג" />
        <span className="muted">אזור {ZONE_LABELS[slot.zone]}</span>
      </div>

      <dl className="details">
        <div>
          <dt>מספר סידורי</dt>
          <dd dir="ltr">{kit.serial}</dd>
        </div>
        <div>
          <dt>מסח״א / מק״ט</dt>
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
        <div className="full note-block">
          <dt>הערה</dt>
          {editingNote ? (
            <dd>
              <NoteField value={note} onChange={setNote} autoFocus />
              <div className="action-row">
                <button className="btn primary small" onClick={saveNote} disabled={busy}>
                  {busy ? 'שומר…' : 'שמירה'}
                </button>
                <button
                  className="btn small"
                  onClick={() => {
                    setNote(kit.note ?? '');
                    setEditingNote(false);
                  }}
                >
                  ביטול
                </button>
              </div>
            </dd>
          ) : (
            <dd className="note-view">
              <span className={kit.note ? '' : 'muted'}>{kit.note || 'אין הערה'}</span>
              <button className="btn small" onClick={() => setEditingNote(true)}>
                {kit.note ? 'עריכת הערה' : 'הוספת הערה'}
              </button>
            </dd>
          )}
        </div>
      </dl>

      {confirm === null && (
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
          <button className="btn ghost-danger" onClick={() => setConfirm('remove')}>
            הסרה מהמערכת
          </button>
          {!faulty && (
            <button className="btn pack" onClick={() => setConfirm('pack')}>
              נארז לפינוי
            </button>
          )}
        </div>
      )}

      {confirm === 'remove' && (
        <div className="confirm-box">
          <p>להסיר את הקיט {kit.serial} מהמערכת? העמדה תתפנה, וההיסטוריה תישמר.</p>
          <div className="action-row">
            <button className="btn danger" onClick={remove} disabled={busy}>
              {busy ? 'מסיר…' : 'כן, הסר'}
            </button>
            <button className="btn" onClick={() => setConfirm(null)}>
              ביטול
            </button>
          </div>
        </div>
      )}

      {confirm === 'pack' && (
        <div className="confirm-box pack">
          <p>
            לסמן את הקיט <bdi dir="ltr">{kit.serial}</bdi> כנארז לפינוי? הקיט יוסר מהמפה וירשם ברשימת &quot;נארז לפינוי&quot; עם תאריך האריזה.
          </p>
          <div className="action-row">
            <button className="btn pack solid" onClick={pack} disabled={busy}>
              {busy ? 'שומר…' : 'כן, נארז'}
            </button>
            <button className="btn" onClick={() => setConfirm(null)}>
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
                {ev.actor ? `${ev.actor} · ` : ''}
                {formatDate(ev.createdAt)}
              </small>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
