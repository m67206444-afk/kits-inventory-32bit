'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '@/lib/client';
import type { SlotDTO, Zone } from '@/lib/types';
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

function groupRows(slots: SlotDTO[]): [number, SlotDTO[]][] {
  const rows = new Map<number, SlotDTO[]>();
  for (const s of slots) rows.set(s.row, [...(rows.get(s.row) ?? []), s]);
  return [...rows.entries()].sort((a, b) => a[0] - b[0]).map(([row, list]) => [row, list.sort((a, b) => a.col - b.col)]);
}

type ZoneGridProps = {
  title: string;
  zone: Zone;
  slots: SlotDTO[];
  canOperate: boolean;
  counterAfterRow?: number;
  onSelect: (slot: SlotDTO) => void;
};

function Cell({ slot, canOperate, onSelect }: { slot: SlotDTO; canOperate: boolean; onSelect: (s: SlotDTO) => void }) {
  const kit = slot.kit;
  const state = !kit ? 'empty' : kit.status === 'SERVICEABLE' ? 'ok' : 'bad';
  const label = kit
    ? `עמדה ${slot.code}, ${kit.status === 'SERVICEABLE' ? 'שמיש' : 'ממתין לתיקון'}, מספר סידורי ${kit.serial}`
    : `עמדה ${slot.code}, פנויה`;
  return (
    <button
      className={`cell ${state}`}
      onClick={() => onSelect(slot)}
      disabled={!kit && !canOperate}
      aria-label={label}
      title={kit ? `${kit.serial} · ${kit.sku}` : 'עמדה פנויה'}
    >
      <span className="cell-tag">{slot.col}</span>
      {kit && (
        <>
          <span className="cell-serial" dir="ltr">
            {kit.serial}
          </span>
          <span className="cell-sku" dir="ltr">
            {kit.sku}
          </span>
        </>
      )}
    </button>
  );
}

function ZoneGrid({ title, zone, slots, canOperate, counterAfterRow, onSelect }: ZoneGridProps) {
  const rows = useMemo(() => groupRows(slots), [slots]);
  const total = slots.length;
  const used = slots.filter((s) => s.kit).length;
  return (
    <section className={`zone zone-${zone.toLowerCase()}`} aria-label={title}>
      <header className="zone-head">
        <h2>{title}</h2>
        <span className="zone-count">
          {used}/{total}
        </span>
      </header>
      <div className="zone-grid">
        {rows.map(([row, cells]) => {
          const groups = zone === 'SERVICEABLE' ? [...new Set(cells.map((c) => c.pairIndex))] : [null];
          return (
            <div key={row} className={`grid-row${counterAfterRow === row ? ' counter' : ''}`}>
              <span className="row-num" aria-hidden>
                {row}
              </span>
              {groups.map((g) => (
                <div key={String(g)} className={zone === 'SERVICEABLE' ? 'pair' : 'run'}>
                  {cells
                    .filter((c) => (g === null ? true : c.pairIndex === g))
                    .map((c) => (
                      <Cell key={c.id} slot={c} canOperate={canOperate} onSelect={onSelect} />
                    ))}
                </div>
              ))}
            </div>
          );
        })}
      </div>
    </section>
  );
}

export default function FloorPlan({ initialSlots, canOperate }: Props) {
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

      <div className="room-scroll">
        <div className="room">
          <ZoneGrid title="שמיש" zone="SERVICEABLE" slots={serviceable} canOperate={canOperate} onSelect={select} />
          <ZoneGrid
            title="ממתין לתיקון"
            zone="UNSERVICEABLE"
            slots={unserviceable}
            canOperate={canOperate}
            counterAfterRow={10}
            onSelect={select}
          />
          <div className="room-side" aria-hidden>
            <div className="waiting-room">חדר ממתין</div>
            <div className="side-bottom">
              <div className="hazmat">חומ״ס</div>
              <div className="worktable">שולחן עבודה</div>
            </div>
          </div>
          <div className="door" aria-hidden>
            <span>דלת</span>
          </div>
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
