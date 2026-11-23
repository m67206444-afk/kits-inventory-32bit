'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Missile from './Missile';

type Phase = 'fly' | 'impact' | 'reveal' | 'out';

// Whole sequence ≈ 4.2s, skippable at any moment (click, Enter, Esc).
const FLIGHT_MS = 2200;
const IMPACT_MS = 450;
const REVEAL_MS = 1100;
const OUT_MS = 450;

/** Spiral (corkscrew) path converging on the screen centre, relative to the centre. */
function spiral(t: number, w: number, h: number) {
  const e = 1 - Math.pow(1 - t, 2.4);
  const radius = Math.max(w, h) * 0.62 * (1 - e);
  const angle = -Math.PI * 0.2 + e * Math.PI * 3.4;
  return { x: radius * Math.cos(angle), y: radius * Math.sin(angle) * 0.58, scale: 0.32 + 0.68 * e };
}

export default function MissileIntro({ onDone }: { onDone: () => void }) {
  const missileRef = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<Phase>('fly');
  const finished = useRef(false);

  const finish = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    onDone();
  }, [onDone]);

  const skip = useCallback(() => {
    setPhase('out');
    setTimeout(finish, 250);
  }, [finish]);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      finish();
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / FLIGHT_MS);
      const el = missileRef.current;
      if (el) {
        const { innerWidth: w, innerHeight: h } = window;
        const p = spiral(t, w, h);
        const prev = spiral(Math.max(0, t - 0.012), w, h);
        const heading = Math.atan2(p.y - prev.y, p.x - prev.x);
        el.style.transform = `translate(${p.x}px, ${p.y}px) rotate(${heading}rad) scale(${p.scale})`;
      }
      if (t < 1) raf = requestAnimationFrame(tick);
      else setPhase('impact');
    };
    raf = requestAnimationFrame(tick);
    const onKey = (e: KeyboardEvent) => (e.key === 'Escape' || e.key === 'Enter') && skip();
    window.addEventListener('keydown', onKey);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKey);
    };
  }, [finish, skip]);

  useEffect(() => {
    if (phase === 'impact') {
      const id = setTimeout(() => setPhase('reveal'), IMPACT_MS);
      return () => clearTimeout(id);
    }
    if (phase === 'reveal') {
      const id = setTimeout(() => setPhase('out'), REVEAL_MS);
      return () => clearTimeout(id);
    }
    if (phase === 'out') {
      const id = setTimeout(finish, OUT_MS);
      return () => clearTimeout(id);
    }
  }, [phase, finish]);

  return (
    <div className={`intro phase-${phase}`} onClick={skip} role="presentation">
      <svg className="intro-globe" viewBox="-300 -300 600 600" aria-hidden>
        {[90, 160, 230, 290].map((r) => (
          <circle key={r} r={r} />
        ))}
        {[-60, -30, 0, 30, 60].map((d) => (
          <ellipse key={d} rx={Math.abs(Math.cos((d * Math.PI) / 180)) * 290} ry={290} />
        ))}
        {[-200, -100, 0, 100, 200].map((y) => (
          <line key={y} x1={-Math.sqrt(290 ** 2 - y ** 2)} x2={Math.sqrt(290 ** 2 - y ** 2)} y1={y} y2={y} />
        ))}
      </svg>

      <svg className="intro-reticle" viewBox="-100 -100 200 200" aria-hidden>
        <circle r="70" />
        <circle r="44" />
        <line x1="-96" x2="-52" y1="0" y2="0" />
        <line x1="52" x2="96" y1="0" y2="0" />
        <line x1="0" x2="0" y1="-96" y2="-52" />
        <line x1="0" x2="0" y1="52" y2="96" />
        {[-34, -22, 22, 34].map((p) => (
          <g key={p}>
            <line x1={p} x2={p} y1="-5" y2="5" />
            <line y1={p} y2={p} x1="-5" x2="5" />
          </g>
        ))}
      </svg>

      <div className="intro-anchor">
        <div className="intro-missile" ref={missileRef}>
          <Missile className="rolling" />
        </div>
      </div>

      <div className="intro-flash" />
      <div className="intro-emblem">
        <img className="intro-logo" src="/logo.png" alt="" />
        <p className="intro-title">ניהול מלאי קיטים</p>
      </div>
      <p className="intro-skip">לחץ לדילוג</p>
    </div>
  );
}
