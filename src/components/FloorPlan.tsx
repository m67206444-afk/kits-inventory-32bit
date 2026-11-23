'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { api } from '@/lib/client';
import type { Catalog } from '@/lib/catalog';
import type { DropOutcome } from '@/lib/dnd';
import { CELL_W, PLAN_H, PLAN_W } from '@/lib/plan';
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
/** Focus-view zoom: k = multiplier of the zone's default size (1 = 100%); cx/cy = view centre in drawing units (null = top centre). */
type FocusView = { k: number; cx: number | null; cy: number | null };
/** Camera-local measurements of the plan and the focused zone (see measureZone). */
type ZoneMeasure = {
  originX: number;
  originY: number;
  planX: number;
  planY: number;
  ux: number;
  uy: number;
  zone: { left: number; top: number; w: number; h: number };
  vw: number;
  vh: number;
  boxLeft: number;
  boxTop: number;
};

const ZOOM_MIN = 0.3;
const ZOOM_MAX = 1.5;
const ZOOM_STEP = 0.1;
const ZOOM_KEY = 'plan-zoom';
const INTRO_KEY = 'intro-played';
/** Breathing room (px) around a focused zone. */
const FOCUS_MARGIN = 28;
/** Room kept free at the top of a focused zone for the back bar. */
const FOCUS_TOP = 66;
/** Default zone size: up to this many times the "whole zone fits the height" size, filling the width when it can. */
const FOCUS_FILL = 1.8;
/** Squares never open larger than this (px wide) by default. */
const FOCUS_MAX_CELL = 120;
/** Focus-view zoom range, relative to the default size (100%). */
const FOCUS_K_MIN = 0.4;
const FOCUS_K_MAX = 3;
const DEFAULT_VIEW: FocusView = { k: 1, cx: null, cy: null };
const NO_CAMERA: Camera = { x: 0, y: 0, s: 1 };
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const roundK = (k: number) => Math.round(clamp(k, FOCUS_K_MIN, FOCUS_K_MAX) * 100) / 100;

/** Default and fit-to-screen scales for a measured zone. */
function zoneScales(m: ZoneMeasure) {
  const fitW = (m.vw - FOCUS_MARGIN * 2) / (m.zone.w * m.ux);
  const fitH = (m.vh - FOCUS_TOP - FOCUS_MARGIN) / (m.zone.h * m.uy);
  const fit = Math.min(fitW, fitH);
  const cellCap = FOCUS_MAX_CELL / (CELL_W * m.ux);
  const base = Math.max(fit, Math.min(fitW, fitH * FOCUS_FILL, cellCap));
  return { fit, base };
}

/** Camera for a focus view, with the centre clamped so the zone can't be panned out of sight. */
function solveView(m: ZoneMeasure, v: FocusView) {
  const s = zoneScales(m).base * v.k;
  // One axis: [padStart, view - padEnd] is the usable band of the viewport.
  const axis = (start: number, size: number, unit: number, view: number, padStart: number, padEnd: number, want: number | null, preferStart: boolean) => {
    const lo = start * unit;
    const hi = (start + size) * unit;
    const shift = (padStart - padEnd) / 2 / s; // centre of the band relative to the viewport centre
    if ((hi - lo) * s <= view - padStart - padEnd) return (lo + hi) / 2 - shift;
    const min = lo + (view / 2 - padStart) / s;
    const max = hi - (view / 2 - padEnd) / s;
    return want === null ? (preferStart ? min : (lo + hi) / 2 - shift) : clamp(want * unit, min, max);
  };
  const px = axis(m.zone.left, m.zone.w, m.ux, m.vw, FOCUS_MARGIN, FOCUS_MARGIN, v.cx, false);
  const py = axis(m.zone.top, m.zone.h, m.uy, m.vh, FOCUS_TOP, FOCUS_MARGIN, v.cy, true);
  return {
    s,
    cx: px / m.ux,
    cy: py / m.uy,
    camera: { x: m.boxLeft + m.vw / 2 - m.originX - s * (m.planX + px), y: m.boxTop + m.vh / 2 - m.originY - s * (m.planY + py), s },
  };
}

const cameraTransform = (c: Camera) => (c.s === 1 && c.x === 0 && c.y === 0 ? undefined : `translate(${c.x}px, ${c.y}px) scale(${c.s})`);

export default function FloorPlan({ initialSlots, catalog }: Props) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const cameraRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoomState] = useState(1);
  const [intro, setIntro] = useState<'pending' | 'play' | 'done'>('pending');
  const [entering, setEntering] = useState(false);
  const [focusZone, setFocusZone] = useState<string | null>(null);
  const [camera, setCamera] = useState<Camera>(NO_CAMERA);
  const [view, setView] = useState<FocusView>(DEFAULT_VIEW);
  /** The focus view while a wheel / drag gesture writes the transform directly (committed to state when it ends). */
  const liveView = useRef<FocusView | null>(null);
  const commitTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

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

  /** Measures the plan and the zone in camera-local px, undoing the live camera transform (it may be mid-transition). */
  const measureZone = useCallback(
    (zoneId: string | null): ZoneMeasure | null => {
      const box = scrollRef.current;
      const cam = cameraRef.current;
      const plan = cam?.querySelector<HTMLElement>('.plan');
      const padded = zoneId ? zoneBox(zoneId, slots, 4) : null;
      // Areas along the top wall carry their name tag above the wall (drawing y ≈ 2–6); keep it in frame.
      const zone = padded && padded.top < 24 ? { ...padded, top: 1, h: padded.h + padded.top - 1 } : padded;
      if (!box || !cam || !plan || !zone) return null;
      const t = getComputedStyle(cam).transform;
      const m = new DOMMatrixReadOnly(t === 'none' ? undefined : t);
      const now: Camera = { x: m.e, y: m.f, s: m.a || 1 };
      const camRect = cam.getBoundingClientRect();
      const planRect = plan.getBoundingClientRect();
      const boxRect = box.getBoundingClientRect();
      return {
        originX: camRect.left - now.x,
        originY: camRect.top - now.y,
        planX: (planRect.left - camRect.left) / now.s,
        planY: (planRect.top - camRect.top) / now.s,
        ux: planRect.width / now.s / PLAN_W,
        uy: planRect.height / now.s / PLAN_H,
        zone,
        vw: box.clientWidth,
        vh: box.clientHeight,
        boxLeft: boxRect.left,
        boxTop: boxRect.top,
      };
    },
    [slots],
  );

  /** Ends a wheel / drag gesture: the directly-written transform becomes React state again. */
  function commitLive() {
    clearTimeout(commitTimer.current);
    const v = liveView.current;
    liveView.current = null;
    cameraRef.current?.classList.remove('cam-live');
    if (v) setView(v);
  }

  const focus = useCallback((zoneId: string | null) => {
    if (zoneId) scrollRef.current?.scrollTo({ top: 0, left: 0 });
    clearTimeout(commitTimer.current);
    liveView.current = null;
    cameraRef.current?.classList.remove('cam-live');
    setView(DEFAULT_VIEW);
    setFocusZone(zoneId);
  }, []);

  useLayoutEffect(() => {
    const m = focusZone ? measureZone(focusZone) : null;
    setCamera(m ? solveView(m, view).camera : NO_CAMERA);
  }, [focusZone, zoom, view, measureZone]);

  useEffect(() => {
    if (!focusZone) return;
    const onResize = () => {
      const m = measureZone(focusZone);
      setCamera(m ? solveView(m, liveView.current ?? view).camera : NO_CAMERA);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !dialog && !document.documentElement.classList.contains('is-dragging')) focus(null);
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKey);
    };
  }, [focusZone, measureZone, dialog, focus, view]);

  /** Focus view as it is on screen right now (mid-gesture included), with its centre resolved. */
  function currentView(): { m: ZoneMeasure; v: FocusView; s: number } | null {
    const m = focusZone ? measureZone(focusZone) : null;
    if (!m) return null;
    const v = liveView.current ?? view;
    const r = solveView(m, v);
    return { m, v: { k: v.k, cx: r.cx, cy: r.cy }, s: r.s };
  }

  /** Gesture frames bypass React (no re-render per event): write the transform, commit once the gesture settles. */
  function applyLive(m: ZoneMeasure, v: FocusView, commitAfter: number | null) {
    const cam = cameraRef.current;
    if (!cam) return;
    const r = solveView(m, v);
    liveView.current = { k: v.k, cx: r.cx, cy: r.cy };
    cam.classList.add('cam-live');
    cam.style.transform = cameraTransform(r.camera) ?? '';
    clearTimeout(commitTimer.current);
    if (commitAfter !== null) commitTimer.current = setTimeout(commitLive, commitAfter);
  }

  /** Focus-view zoom buttons: keep the centre and let the camera transition carry the change. */
  function zoomFocus(next: number | 'fit' | 'reset') {
    const cur = currentView();
    if (!cur) return;
    commitLive();
    if (next === 'reset') return setView(DEFAULT_VIEW);
    if (next === 'fit') {
      const { fit, base } = zoneScales(cur.m);
      const z = cur.m.zone;
      return setView({ k: Math.max(FOCUS_K_MIN, Math.floor((fit / base) * 100) / 100), cx: z.left + z.w / 2, cy: z.top + z.h / 2 });
    }
    setView({ ...cur.v, k: roundK(next) });
  }

  // Wheel: Ctrl + wheel zooms the map around the pointer (in every view); a plain wheel pans a focused zone.
  const wheelRef = useRef<(e: WheelEvent) => void>(() => {});
  wheelRef.current = (e: WheelEvent) => {
    const px = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
    const zoomGesture = e.ctrlKey || e.metaKey;
    if (!focusZone) {
      if (!zoomGesture) return; // plain wheel: native scrolling, as before
      e.preventDefault();
      const plan = cameraRef.current?.querySelector<HTMLElement>('.plan');
      if (!plan) return;
      const before = plan.getBoundingClientRect();
      const fx = (e.clientX - before.left) / before.width;
      const fy = (e.clientY - before.top) / before.height;
      const next = Math.round(clamp(zoom * Math.exp(-e.deltaY * px * 0.0015), ZOOM_MIN, ZOOM_MAX) * 100) / 100;
      if (next === zoom) return;
      setZoom(next);
      requestAnimationFrame(() => {
        const after = plan.getBoundingClientRect();
        scrollRef.current?.scrollBy({ left: after.left + fx * after.width - e.clientX, top: after.top + fy * after.height - e.clientY });
      });
      return;
    }
    e.preventDefault();
    if (document.documentElement.classList.contains('is-dragging')) return;
    const cur = currentView();
    if (!cur) return;
    const { m, v, s } = cur;
    if (zoomGesture) {
      const k = roundK(v.k * Math.exp(-e.deltaY * px * 0.0015));
      const s2 = (s / v.k) * k;
      // Keep the drawing point under the pointer where it is.
      const ox = e.clientX - (m.boxLeft + m.vw / 2);
      const oy = e.clientY - (m.boxTop + m.vh / 2);
      const ux = (v.cx ?? 0) + ox / (s * m.ux);
      const uy = (v.cy ?? 0) + oy / (s * m.uy);
      applyLive(m, { k, cx: ux - ox / (s2 * m.ux), cy: uy - oy / (s2 * m.uy) }, 160);
    } else {
      const sideways = e.shiftKey && !e.deltaX;
      const dx = (sideways ? e.deltaY : e.deltaX) * px;
      const dy = sideways ? 0 : e.deltaY * px;
      applyLive(m, { k: v.k, cx: (v.cx ?? 0) + dx / (s * m.ux), cy: (v.cy ?? 0) + dy / (s * m.uy) }, 160);
    }
  };
  useEffect(() => {
    const box = scrollRef.current;
    if (!box) return;
    const onWheel = (e: WheelEvent) => wheelRef.current(e);
    box.addEventListener('wheel', onWheel, { passive: false });
    return () => box.removeEventListener('wheel', onWheel);
  }, []);

  // Drag the empty background of a focused zone to pan (the squares keep their own drag-and-drop).
  const pan = useRef<{ id: number; x: number; y: number; m: ZoneMeasure; v: FocusView; s: number } | null>(null);
  function onPanStart(e: React.PointerEvent<HTMLDivElement>) {
    if (!focusZone || e.button !== 0 || pan.current) return;
    if ((e.target as HTMLElement).closest('.cell, button, a, input, textarea, select, .focus-bar')) return;
    const cur = currentView();
    if (!cur) return;
    pan.current = { id: e.pointerId, x: e.clientX, y: e.clientY, ...cur };
    e.currentTarget.setPointerCapture(e.pointerId);
    e.currentTarget.classList.add('panning');
  }
  function onPanMove(e: React.PointerEvent<HTMLDivElement>) {
    const p = pan.current;
    if (!p || e.pointerId !== p.id) return;
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    applyLive(p.m, { k: p.v.k, cx: (p.v.cx ?? 0) - dx / (p.s * p.m.ux), cy: (p.v.cy ?? 0) - dy / (p.s * p.m.uy) }, null);
  }
  function onPanEnd(e: React.PointerEvent<HTMLDivElement>) {
    const p = pan.current;
    if (!p || e.pointerId !== p.id) return;
    pan.current = null;
    e.currentTarget.classList.remove('panning');
    commitLive();
  }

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
          <button
            className="btn small"
            onClick={() => (focusZone ? zoomFocus(view.k - ZOOM_STEP) : setZoom(zoom - ZOOM_STEP))}
            disabled={focusZone ? view.k <= FOCUS_K_MIN : zoom <= ZOOM_MIN}
            aria-label="הקטנה"
          >
            −
          </button>
          <button className="btn small" onClick={() => (focusZone ? zoomFocus('reset') : setZoom(1))} aria-label="גודל מקורי">
            {Math.round((focusZone ? view.k : zoom) * 100)}%
          </button>
          <button
            className="btn small"
            onClick={() => (focusZone ? zoomFocus(view.k + ZOOM_STEP) : setZoom(zoom + ZOOM_STEP))}
            disabled={focusZone ? view.k >= FOCUS_K_MAX : zoom >= ZOOM_MAX}
            aria-label="הגדלה"
          >
            +
          </button>
          <button className="btn small" onClick={() => (focusZone ? zoomFocus('fit') : fitToScreen())}>
            התאם למסך
          </button>
        </div>
      </div>

      <div
        className={`room-scroll${focusZone ? ' focused' : ''}`}
        ref={scrollRef}
        onPointerDown={onPanStart}
        onPointerMove={onPanMove}
        onPointerUp={onPanEnd}
        onPointerCancel={onPanEnd}
      >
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
          style={{ transform: cameraTransform(camera) }}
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
