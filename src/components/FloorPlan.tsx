'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { api } from '@/lib/client';
import type { Catalog } from '@/lib/catalog';
import type { DropOutcome } from '@/lib/dnd';
import { PLAN_H, PLAN_W } from '@/lib/plan';
import type { SlotDTO } from '@/lib/types';
import { ZONES, zoneBox } from '@/lib/zones';
import BuildingPlan from './BuildingPlan';
import MissileIntro from './MissileIntro';
import { useKitDrag } from './useKitDrag';
import ColorLegendDialog from './dialogs/ColorLegendDialog';
import FaultDialog from './dialogs/FaultDialog';
import IntakeDialog from './dialogs/IntakeDialog';
import MoveDialog from './dialogs/MoveDialog';
import SlotDialog from './dialogs/SlotDialog';
import SwapDialog from './dialogs/SwapDialog';
import TransferDialog from './dialogs/TransferDialog';

type Dialog =
  | null
  | { type: 'slot'; slotId: string }
  | { type: 'intake'; slotId?: string }
  | { type: 'transfer'; slotId?: string; kitId?: string }
  | { type: 'fault'; slotId: string; targetSlotId?: string }
  | { type: 'move'; slotId: string }
  | { type: 'swap'; fromId: string; toId: string }
  | { type: 'legend' };

type Props = { initialSlots: SlotDTO[]; catalog: Catalog };
type Camera = { x: number; y: number; s: number };

const ZOOM_MIN = 0.3;
const ZOOM_MAX = 1.5;
const ZOOM_STEP = 0.1;
const ZOOM_KEY = 'plan-zoom';
const INTRO_KEY = 'intro-played';
/** Largest magnification the zone focus view uses. */
const FOCUS_MAX_SCALE = 2.4;
/** Breathing room (px) around a focused zone. */
const FOCUS_MARGIN = 28;
const NO_CAMERA: Camera = { x: 0, y: 0, s: 1 };

export default function FloorPlan({ initialSlots, catalog }: Props) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const cameraRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoomState] = useState(1);
  const [intro, setIntro] = useState<'pending' | 'play' | 'done'>('pending');
  const [entering, setEntering] = useState(false);
  const [focusZone, setFocusZone] = useState<string | null>(null);
  const [camera, setCamera] = useState<Camera>(NO_CAMERA);

  useEffect(() => {
    try {
      const saved = Number(localStorage.getItem(ZOOM_KEY));
      if (saved >= ZOOM_MIN && saved <= ZOOM_MAX) setZoomState(saved);
    } catch {
      /* storage unavailable: keep 100% */
    }
    let played = false;
    try {
      played = sessionStorage.getItem(INTRO_KEY) === '1';
    } catch {
      /* storage unavailable: play the intro */
    }
    setIntro(played ? 'done' : 'play');
  }, []);

  const introDone = useCallback(() => {
    try {
      sessionStorage.setItem(INTRO_KEY, '1');
    } catch {
      /* ignore */
    }
    setIntro('done');
    setEntering(true);
    setTimeout(() => setEntering(false), 1400);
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
  const [toast, setToast] = useState<{ text: string; tone?: 'error' } | null>(null);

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
    const id = setTimeout(() => setToast(null), 3800);
    return () => clearTimeout(id);
  }, [toast]);

  /* ---------- Zone focus: a camera move over the unchanged plan ---------- */

  const computeCamera = useCallback(
    (zoneId: string | null): Camera => {
      const box = scrollRef.current;
      const cam = cameraRef.current;
      const plan = cam?.querySelector<HTMLElement>('.plan');
      const padded = zoneId ? zoneBox(zoneId, slots, 4) : null;
      // Areas along the top wall carry their name tag above the wall (drawing y ≈ 2–6); keep it in frame.
      const target = padded && padded.top < 24 ? { ...padded, top: 1, h: padded.h + padded.top - 1 } : padded;
      if (!box || !cam || !plan || !target) return NO_CAMERA;
      // The live transform (mid-transition when switching zones quickly), not the last target.
      const m = new DOMMatrixReadOnly(getComputedStyle(cam).transform === 'none' ? undefined : getComputedStyle(cam).transform);
      const now: Camera = { x: m.e, y: m.f, s: m.a || 1 };
      const camRect = cam.getBoundingClientRect();
      const planRect = plan.getBoundingClientRect();
      const boxRect = box.getBoundingClientRect();
      // Undo the current camera transform to get untransformed (camera-local) measurements.
      const originX = camRect.left - now.x;
      const originY = camRect.top - now.y;
      const planX = (planRect.left - camRect.left) / now.s;
      const planY = (planRect.top - camRect.top) / now.s;
      const ux = planRect.width / now.s / PLAN_W;
      const uy = planRect.height / now.s / PLAN_H;
      const bw = target.w * ux;
      const bh = target.h * uy;
      const s = Math.min(FOCUS_MAX_SCALE, (box.clientWidth - FOCUS_MARGIN * 2) / bw, (box.clientHeight - FOCUS_MARGIN * 2) / bh);
      const cx = planX + (target.left + target.w / 2) * ux;
      const cy = planY + (target.top + target.h / 2) * uy;
      return {
        x: boxRect.left + box.clientWidth / 2 - originX - s * cx,
        y: boxRect.top + box.clientHeight / 2 - originY - s * cy,
        s,
      };
    },
    [slots],
  );

  const focus = useCallback((zoneId: string | null) => {
    if (zoneId) scrollRef.current?.scrollTo({ top: 0, left: 0 });
    setFocusZone(zoneId);
  }, []);

  useLayoutEffect(() => {
    setCamera(computeCamera(focusZone));
  }, [focusZone, zoom, computeCamera]);

  useEffect(() => {
    if (!focusZone) return;
    const onResize = () => setCamera(computeCamera(focusZone));
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !dialog && !document.documentElement.classList.contains('is-dragging')) focus(null);
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKey);
    };
  }, [focusZone, computeCamera, dialog, focus]);

  /* ---------- Data views ---------- */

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
      setToast({ text: msg });
      refresh();
    },
    [refresh],
  );

  /* ---------- Drag and drop ---------- */

  const onDrop = useCallback(
    async (from: SlotDTO, to: SlotDTO, outcome: DropOutcome) => {
      const kit = from.kit!;
      if (outcome === 'move') {
        // Optimistic: show the kit in its new square at once, roll back if the server refuses.
        setSlots((cur) => cur.map((s) => (s.id === from.id ? { ...s, kit: null } : s.id === to.id ? { ...s, kit } : s)));
        try {
          await api(`/api/kits/${kit.id}`, { body: { action: 'move', slotId: to.id } });
          setToast({ text: `הקיט ${kit.serial} הועבר לעמדה ${to.code}` });
        } catch (err) {
          setToast({ text: err instanceof Error ? err.message : 'ההעברה נכשלה', tone: 'error' });
        }
        refresh();
        return;
      }
      if (outcome === 'swap') setDialog({ type: 'swap', fromId: from.id, toId: to.id });
      else if (outcome === 'fault') setDialog({ type: 'fault', slotId: from.id, targetSlotId: to.id });
      else if (outcome === 'repair') setDialog({ type: 'transfer', kitId: kit.id, slotId: to.id });
    },
    [refresh],
  );

  const onReject = useCallback(() => {
    setToast({ text: 'העמדה תפוסה באזור אחר – אפשר להחליף מקומות רק בתוך אותו אזור', tone: 'error' });
  }, []);

  const { onDragStart, shouldSuppressClick } = useKitDrag({ slots, scrollRef, onDrop, onReject });

  function select(slot: SlotDTO) {
    if (shouldSuppressClick()) return;
    if (slot.kit) return setDialog({ type: 'slot', slotId: slot.id });
    setDialog(slot.zone === 'SERVICEABLE' ? { type: 'transfer', slotId: slot.id } : { type: 'intake', slotId: slot.id });
  }

  const dialogSlot = dialog && (dialog.type === 'fault' || dialog.type === 'move' || dialog.type === 'slot') ? byId(dialog.slotId) : undefined;
  const current = dialog?.type === 'slot' ? dialogSlot : undefined;
  const kitSlot = dialogSlot?.kit ? dialogSlot : undefined;
  const swapFrom = dialog?.type === 'swap' ? byId(dialog.fromId) : undefined;
  const swapTo = dialog?.type === 'swap' ? byId(dialog.toId) : undefined;
  const activeZone = ZONES.find((z) => z.id === focusZone);

  return (
    <div className={`plan-page${intro === 'pending' ? ' pre-intro' : ''}${intro === 'play' ? ' under-intro' : ''}${entering ? ' entering' : ''}`}>
      {intro === 'play' && <MissileIntro onDone={introDone} />}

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
        <div className="toolbar-actions">
          <button className="btn danger" onClick={() => setDialog({ type: 'intake' })}>
            קליטת קיט לא שמיש
          </button>
          <button className="btn success" onClick={() => setDialog({ type: 'transfer' })}>
            העברה לשמיש
          </button>
        </div>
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
        {catalog.groups.map((g) => (
          <span key={g.id}>
            <i className="sw" style={{ background: g.fill }} /> {g.label}
          </span>
        ))}
        <button className="btn small legend-btn" onClick={() => setDialog({ type: 'legend' })}>
          מקרא צבעים
        </button>
      </div>

      <div className="plan-controls">
        <div className="zone-chips" role="group" aria-label="מעבר בין אזורים">
          <button className={`chip${focusZone === null ? ' on' : ''}`} onClick={() => focus(null)} aria-pressed={focusZone === null}>
            כל המבנה
          </button>
          {ZONES.map((z) => (
            <button key={z.id} className={`chip${focusZone === z.id ? ' on' : ''}`} onClick={() => focus(z.id)} aria-pressed={focusZone === z.id}>
              {z.short}
            </button>
          ))}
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
      </div>

      <div className={`room-scroll${focusZone ? ' focused' : ''}`} ref={scrollRef}>
        {activeZone && (
          <div className="focus-bar" role="status">
            <button className="btn primary back-btn" onClick={() => focus(null)}>
              <span aria-hidden>→</span> חזרה למפה המלאה
            </button>
            <strong>{activeZone.label}</strong>
          </div>
        )}
        <div
          className="plan-camera"
          ref={cameraRef}
          style={{ transform: camera.s === 1 && camera.x === 0 && camera.y === 0 ? undefined : `translate(${camera.x}px, ${camera.y}px) scale(${camera.s})` }}
        >
          <div className="plan-zoomed" style={{ zoom }}>
            <BuildingPlan slots={slots} catalog={catalog} focusZone={focusZone} onSelect={select} onDragStart={onDragStart} onFocusZone={focus} />
          </div>
        </div>
      </div>

      {current?.kit && (
        <SlotDialog
          slot={current}
          catalog={catalog}
          onClose={close}
          onDone={done}
          onTransfer={() => setDialog({ type: 'transfer', kitId: current.kit!.id })}
          onFault={() => setDialog({ type: 'fault', slotId: current.id })}
          onMove={() => setDialog({ type: 'move', slotId: current.id })}
        />
      )}
      {dialog?.type === 'intake' && (
        <IntakeDialog freeSlots={freeUnserviceable} catalog={catalog} initialSlotId={dialog.slotId} onClose={close} onDone={done} />
      )}
      {dialog?.type === 'transfer' && (
        <TransferDialog
          faultyKits={faultyKits}
          freeSlots={freeServiceable}
          catalog={catalog}
          initialKitId={dialog.kitId}
          initialSlotId={dialog.slotId}
          onClose={close}
          onDone={done}
        />
      )}
      {dialog?.type === 'fault' && kitSlot?.kit && (
        <FaultDialog kit={kitSlot.kit} freeSlots={freeUnserviceable} initialSlotId={dialog.targetSlotId} onClose={close} onDone={done} />
      )}
      {dialog?.type === 'move' && kitSlot?.kit && (
        <MoveDialog kit={kitSlot.kit} freeSlots={kitSlot.zone === 'SERVICEABLE' ? freeServiceable : freeUnserviceable} onClose={close} onDone={done} />
      )}
      {dialog?.type === 'swap' && swapFrom?.kit && swapTo?.kit && <SwapDialog from={swapFrom} to={swapTo} onClose={close} onDone={done} />}
      {dialog?.type === 'legend' && <ColorLegendDialog catalog={catalog} onClose={close} />}

      {toast && (
        <div className={`toast${toast.tone === 'error' ? ' error' : ''}`} role="status" key={toast.text}>
          {toast.text}
        </div>
      )}
    </div>
  );
}
