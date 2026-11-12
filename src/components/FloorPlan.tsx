'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '@/lib/client';
import type { SlotDTO } from '@/lib/types';
import BuildingPlan from './BuildingPlan';
import FaultDialog from './dialogs/FaultDialog';
import IntakeDialog from './dialogs/IntakeDialog';
import MoveDialog from './dialogs/MoveDialog';
import SlotDialog from './dialogs/SlotDialog';
import TransferDialog from './dialogs/TransferDialog';

type Dialog =
  | null
  | { type: 'slot'; slotId: string }
  | { type: 'intake'; slotId?: string }
  | { type: 'transfer'; slotId?: string; kitId?: string }
  | { type: 'fault'; slotId: string }
  | { type: 'move'; slotId: string };

type Props = { initialSlots: SlotDTO[]; canOperate: boolean };

const ZOOM_MIN = 0.3;
const ZOOM_MAX = 1.5;
const ZOOM_STEP = 0.1;
const ZOOM_KEY = 'plan-zoom';

export default function FloorPlan({ initialSlots, canOperate }: Props) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoomState] = useState(1);

  useEffect(() => {
    try {
      const saved = Number(localStorage.getItem(ZOOM_KEY));
      if (saved >= ZOOM_MIN && saved <= ZOOM_MAX) setZoomState(saved);
    } catch {
      /* storage unavailable: keep 100% */
    }
  }, []);

  function setZoom(value: number) {
    const next = Math.round(Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, value)) * 100) / 100;
    setZoomState(next);
    try {
      localStorage.setItem(ZOOM_KEY, String(next));
    } catch {
      /* ignore */
    }
  }

  function fitToScreen() {
    const box = scrollRef.current;
    const plan = box?.querySelector<HTMLElement>('.plan');
    if (!box || !plan) return;
    const natural = plan.offsetWidth;
    if (natural > 0) setZoom(Math.floor(((box.clientWidth - 8) / natural) * 100) / 100);
  }

  const [slots, setSlots] = useState(initialSlots);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [toast, setToast] = useState('');

  const refresh = useCallback(async () => {
    try {
      setSlots((await api<{ slots: SlotDTO[] }>('/api/slots')).slots);
    } catch {
      /* transient refresh failure; next poll retries */
    }
  }, []);

  useEffect(() => {
    const id = setInterval(() => document.visibilityState === 'visible' && refresh(), 30000);
    return () => clearInterval(id);
  }, [refresh]);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(''), 3500);
    return () => clearTimeout(id);
  }, [toast]);

  const serviceable = useMemo(() => slots.filter((s) => s.zone === 'SERVICEABLE'), [slots]);
  const unserviceable = useMemo(() => slots.filter((s) => s.zone === 'UNSERVICEABLE'), [slots]);
  const freeServiceable = serviceable.filter((s) => !s.kit);
  const freeUnserviceable = unserviceable.filter((s) => !s.kit);
  const faultyKits = unserviceable.filter((s) => s.kit);
  const byId = (id?: string) => slots.find((s) => s.id === id);

  const close = useCallback(() => setDialog(null), []);
  const done = useCallback(
    (msg: string) => {
      setDialog(null);
      setToast(msg);
      refresh();
    },
    [refresh],
  );

  function select(slot: SlotDTO) {
    if (slot.kit) return setDialog({ type: 'slot', slotId: slot.id });
    if (!canOperate) return;
    setDialog(slot.zone === 'SERVICEABLE' ? { type: 'transfer', slotId: slot.id } : { type: 'intake', slotId: slot.id });
  }

  const dialogSlot = dialog && 'slotId' in dialog && dialog.type !== 'intake' && dialog.type !== 'transfer' ? byId(dialog.slotId) : undefined;
  const current = dialog?.type === 'slot' ? byId(dialog.slotId) : undefined;
  const kitSlot = dialogSlot?.kit ? dialogSlot : undefined;

  return (
    <div className="plan-page">
      <div className="toolbar">
        <div className="stats" aria-label="סיכום">
          <span className="stat ok">
            <b>{serviceable.filter((s) => s.kit).length}</b> שמישים
          </span>
          <span className="stat bad">
            <b>{faultyKits.length}</b> ממתינים לתיקון
          </span>
          <span className="stat">
            <b>{freeServiceable.length + freeUnserviceable.length}</b> עמדות פנויות
          </span>
        </div>
        {canOperate && (
          <div className="toolbar-actions">
            <button className="btn danger" onClick={() => setDialog({ type: 'intake' })}>
              קליטת קיט לא שמיש
            </button>
            <button className="btn success" onClick={() => setDialog({ type: 'transfer' })}>
              העברה לשמיש
            </button>
          </div>
        )}
      </div>

      <div className="legend" aria-label="מקרא">
        <span>
          <i className="sw empty" /> פנוי
        </span>
        <span>
          <i className="sw ok" /> קיט שמיש
        </span>
        <span>
          <i className="sw bad" /> ממתין לתיקון דרג ד׳
        </span>
      </div>

      <div className="plan-zoom" role="group" aria-label="תצוגת המפה">
        <button className="btn small" onClick={() => setZoom(zoom - ZOOM_STEP)} disabled={zoom <= ZOOM_MIN} aria-label="הקטנה">
          −
        </button>
        <button className="btn small" onClick={() => setZoom(1)} aria-label="גודל מקורי">
          {Math.round(zoom * 100)}%
        </button>
        <button className="btn small" onClick={() => setZoom(zoom + ZOOM_STEP)} disabled={zoom >= ZOOM_MAX} aria-label="הגדלה">
          +
        </button>
        <button className="btn small" onClick={fitToScreen}>
          התאם למסך
        </button>
      </div>

      <div className="room-scroll" ref={scrollRef}>
        <div className="plan-zoomed" style={{ zoom }}>
          <BuildingPlan slots={slots} canOperate={canOperate} onSelect={select} />
        </div>
      </div>

      {current?.kit && (
        <SlotDialog
          slot={current}
          canOperate={canOperate}
          onClose={close}
          onDone={done}
          onTransfer={() => setDialog({ type: 'transfer', kitId: current.kit!.id })}
          onFault={() => setDialog({ type: 'fault', slotId: current.id })}
          onMove={() => setDialog({ type: 'move', slotId: current.id })}
        />
      )}
      {dialog?.type === 'intake' && (
        <IntakeDialog freeSlots={freeUnserviceable} initialSlotId={dialog.slotId} onClose={close} onDone={done} />
      )}
      {dialog?.type === 'transfer' && (
        <TransferDialog
          faultyKits={faultyKits}
          freeSlots={freeServiceable}
          initialKitId={dialog.kitId}
          initialSlotId={dialog.slotId}
          onClose={close}
          onDone={done}
        />
      )}
      {dialog?.type === 'fault' && kitSlot?.kit && (
        <FaultDialog kit={kitSlot.kit} freeSlots={freeUnserviceable} onClose={close} onDone={done} />
      )}
      {dialog?.type === 'move' && kitSlot?.kit && (
        <MoveDialog
          kit={kitSlot.kit}
          freeSlots={kitSlot.zone === 'SERVICEABLE' ? freeServiceable : freeUnserviceable}
          onClose={close}
          onDone={done}
        />
      )}

      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );
}
