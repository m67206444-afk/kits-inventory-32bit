'use client';

import { useCallback, useEffect, useRef, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import { dropOutcome, type DropOutcome } from '@/lib/dnd';
import type { SlotDTO } from '@/lib/types';

/*
 * Drag a kit from one square to another, like dragging a folder in Windows.
 * Track phase: the floating copy follows the pointer 1:1 (direct transform writes, no React state per move).
 * Release phase: it flies into the target square, or back home when the drop is cancelled or not allowed.
 * A press that moves less than DRAG_THRESHOLD is a normal click and opens the square as before.
 */
const DRAG_THRESHOLD = 6;
const EDGE = 48;
const FLY_IN_MS = 200;
const FLY_BACK_MS = 240;
const EASE_OUT = 'cubic-bezier(0.23, 1, 0.32, 1)';

const HINT_CLASS: Record<DropOutcome, string> = {
  none: '',
  move: 'drop-ok',
  swap: 'drop-ok',
  fault: 'drop-ask',
  repair: 'drop-ask',
  reject: 'drop-no',
};

type Session = {
  from: SlotDTO;
  pointerId: number;
  source: HTMLButtonElement;
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  rect: DOMRect;
  ghost: HTMLElement | null;
  target: HTMLElement | null;
  targetSlot: SlotDTO | null;
  outcome: DropOutcome;
  tilt: number;
  scrollRaf: number;
};

type Options = {
  slots: SlotDTO[];
  scrollRef: RefObject<HTMLElement | null>;
  onDrop: (from: SlotDTO, to: SlotDTO, outcome: DropOutcome) => void;
  onReject: (from: SlotDTO, to: SlotDTO) => void;
};

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function useKitDrag({ slots, scrollRef, onDrop, onReject }: Options) {
  const session = useRef<Session | null>(null);
  const suppressClickUntil = useRef(0);
  const latest = useRef({ slots, onDrop, onReject });
  latest.current = { slots, onDrop, onReject };

  const setTarget = (s: Session, el: HTMLElement | null) => {
    if (s.target === el) return;
    if (s.target) s.target.classList.remove('drop-ok', 'drop-ask', 'drop-no');
    s.target = el;
    s.targetSlot = el ? (latest.current.slots.find((x) => x.id === el.dataset.slotId) ?? null) : null;
    s.outcome = s.targetSlot ? dropOutcome(s.from, s.targetSlot) : 'none';
    const hint = HINT_CLASS[s.outcome];
    if (el && hint) el.classList.add(hint);
  };

  const cleanup = useCallback((s: Session) => {
    cancelAnimationFrame(s.scrollRaf);
    s.source.classList.remove('drag-source');
    document.documentElement.classList.remove('is-dragging');
    if (s.target) s.target.classList.remove('drop-ok', 'drop-ask', 'drop-no');
    try {
      s.source.releasePointerCapture(s.pointerId);
    } catch {
      /* already released */
    }
  }, []);

  /** Animate the floating copy to a screen position, then remove it. */
  const fly = (ghost: HTMLElement, dx: number, dy: number, ms: number, done: () => void) => {
    if (reducedMotion()) {
      ghost.remove();
      done();
      return;
    }
    ghost.style.transition = `transform ${ms}ms ${EASE_OUT}, box-shadow ${ms}ms ${EASE_OUT}`;
    ghost.classList.add('landing');
    ghost.style.transform = `translate(${dx}px, ${dy}px)`;
    const finish = () => {
      ghost.remove();
      done();
    };
    ghost.addEventListener('transitionend', finish, { once: true });
    setTimeout(finish, ms + 80); // in case transitionend does not fire
  };

  const end = useCallback(
    (cancelled: boolean) => {
      const s = session.current;
      if (!s) return;
      session.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('keydown', onKey, true);
      if (!s.ghost) {
        cleanup(s);
        return; // never became a drag: let the click through
      }
      suppressClickUntil.current = Date.now() + 400;
      const { from, targetSlot, outcome, target, ghost } = s;
      const accepted = !cancelled && targetSlot && target && outcome !== 'none' && outcome !== 'reject';
      cleanup(s);
      if (accepted) {
        const r = target.getBoundingClientRect();
        let once = false;
        fly(ghost, r.left - s.rect.left, r.top - s.rect.top, FLY_IN_MS, () => {
          if (once) return;
          once = true;
          latest.current.onDrop(from, targetSlot, outcome);
        });
      } else {
        if (!cancelled && targetSlot && outcome === 'reject') latest.current.onReject(from, targetSlot);
        fly(ghost, 0, 0, FLY_BACK_MS, () => {});
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cleanup],
  );

  function startDrag(s: Session) {
    // The floating copy is drawn at the square's layout size and scaled to its on-screen size,
    // so it looks identical at any map zoom or zone magnification.
    const ghost = document.createElement('div');
    ghost.className = 'drag-ghost';
    ghost.setAttribute('aria-hidden', 'true');
    Object.assign(ghost.style, { left: `${s.rect.left}px`, top: `${s.rect.top}px`, width: `${s.rect.width}px`, height: `${s.rect.height}px` });
    const copy = s.source.cloneNode(true) as HTMLElement;
    copy.removeAttribute('data-slot-id');
    copy.classList.remove('drop-ok', 'drop-ask', 'drop-no');
    const w = s.source.offsetWidth || s.rect.width;
    const h = s.source.offsetHeight || s.rect.height;
    Object.assign(copy.style, {
      position: 'absolute',
      left: '0',
      top: '0',
      width: `${w}px`,
      height: `${h}px`,
      gridColumn: '',
      gridRow: '',
      transformOrigin: '0 0',
      transform: `scale(${s.rect.width / w}, ${s.rect.height / h})`,
    });
    ghost.appendChild(copy);
    document.body.appendChild(ghost);
    s.ghost = ghost;
    s.source.classList.add('drag-source');
    document.documentElement.classList.add('is-dragging');
    try {
      s.source.setPointerCapture(s.pointerId);
    } catch {
      /* pointer already gone */
    }
    autoScroll(s);
  }

  /** Scrolls the map while the pointer rests near its edge. */
  function autoScroll(s: Session) {
    const box = scrollRef.current;
    const step = () => {
      if (session.current !== s || !box) return;
      const r = box.getBoundingClientRect();
      const vx = s.lastX < r.left + EDGE ? -1 : s.lastX > r.right - EDGE ? 1 : 0;
      const vy = s.lastY < r.top + EDGE ? -1 : s.lastY > r.bottom - EDGE ? 1 : 0;
      if (vx || vy) {
        box.scrollBy(vx * 10, vy * 10);
        hitTest(s);
      }
      s.scrollRaf = requestAnimationFrame(step);
    };
    s.scrollRaf = requestAnimationFrame(step);
  }

  function hitTest(s: Session) {
    const el = document.elementFromPoint(s.lastX, s.lastY)?.closest<HTMLElement>('[data-slot-id]') ?? null;
    setTarget(s, el && el !== s.source ? el : null);
  }

  function onMove(e: PointerEvent) {
    const s = session.current;
    if (!s || e.pointerId !== s.pointerId) return;
    const dx = e.clientX - s.startX;
    const dy = e.clientY - s.startY;
    if (!s.ghost) {
      if (Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
      startDrag(s);
    }
    e.preventDefault();
    // A slight lean toward the direction of travel, eased so it does not jitter.
    const target = Math.max(-4, Math.min(4, (e.clientX - s.lastX) * 0.6));
    s.tilt += (target - s.tilt) * 0.25;
    s.lastX = e.clientX;
    s.lastY = e.clientY;
    s.ghost!.style.transform = `translate(${dx}px, ${dy}px) scale(1.06) rotate(${s.tilt.toFixed(2)}deg)`;
    hitTest(s);
  }

  function onUp(e: PointerEvent) {
    if (session.current && e.pointerId === session.current.pointerId) end(false);
  }
  function onCancel(e: PointerEvent) {
    if (session.current && e.pointerId === session.current.pointerId) end(true);
  }
  function onKey(e: KeyboardEvent) {
    if (e.key === 'Escape' && session.current?.ghost) {
      e.stopPropagation();
      e.preventDefault();
      end(true);
    }
  }

  const onDragStart = useCallback(
    (slot: SlotDTO, e: ReactPointerEvent<HTMLButtonElement>) => {
      if (session.current || e.button !== 0 || !slot.kit || !e.isPrimary) return;
      session.current = {
        from: slot,
        pointerId: e.pointerId,
        source: e.currentTarget,
        startX: e.clientX,
        startY: e.clientY,
        lastX: e.clientX,
        lastY: e.clientY,
        rect: e.currentTarget.getBoundingClientRect(),
        ghost: null,
        target: null,
        targetSlot: null,
        outcome: 'none',
        tilt: 0,
        scrollRaf: 0,
      };
      window.addEventListener('pointermove', onMove, { passive: false });
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onCancel);
      window.addEventListener('keydown', onKey, true);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useEffect(() => () => end(true), [end]);

  /** True right after a drag ended, so the click that follows the drop does not open the square. */
  const shouldSuppressClick = useCallback(() => Date.now() < suppressClickUntil.current, []);

  return { onDragStart, shouldSuppressClick };
}
