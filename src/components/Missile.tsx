import { useId } from 'react';

/**
 * Side view of a guided munition in the style of the unit emblem.
 * The roll illusion comes from CSS: the two fin pairs scale vertically out of phase
 * while the sheen and the stencil slide across the body (see .missile in globals.css).
 */
export default function Missile({ className = '', label = 'GBU-31 JDAM' }: { className?: string; label?: string }) {
  const id = useId().replace(/:/g, '');
  const g = (name: string) => `${name}-${id}`;
  return (
    <svg className={`missile ${className}`} viewBox="0 0 420 120" aria-hidden focusable="false">
      <defs>
        <linearGradient id={g('body')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3a3d36" />
          <stop offset="0.28" stopColor="#9da291" />
          <stop offset="0.42" stopColor="#d6d9cb" />
          <stop offset="0.62" stopColor="#737869" />
          <stop offset="1" stopColor="#262823" />
        </linearGradient>
        <linearGradient id={g('nose')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#4d5056" />
          <stop offset="0.32" stopColor="#cfd2d8" />
          <stop offset="0.45" stopColor="#f4f5f7" />
          <stop offset="0.7" stopColor="#8a8d93" />
          <stop offset="1" stopColor="#2f3135" />
        </linearGradient>
        <linearGradient id={g('fin')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#c9ccd1" />
          <stop offset="0.5" stopColor="#8d9096" />
          <stop offset="1" stopColor="#4c4e53" />
        </linearGradient>
        <radialGradient id={g('flame')} cx="0.75" cy="0.5" r="0.75">
          <stop offset="0" stopColor="#fffbe6" />
          <stop offset="0.3" stopColor="#ffd27a" />
          <stop offset="0.65" stopColor="#ff8a2a" stopOpacity="0.75" />
          <stop offset="1" stopColor="#ff5a00" stopOpacity="0" />
        </radialGradient>
        <clipPath id={g('hull')}>
          <rect x="100" y="40" width="232" height="40" rx="5" />
          <path d="M330 40 C372 42 404 50 420 60 C404 70 372 78 330 80 Z" />
        </clipPath>
      </defs>

      <g className="missile-flame">
        <ellipse cx="34" cy="60" rx="40" ry="11" fill={`url(#${g('flame')})`} />
        <ellipse cx="52" cy="60" rx="14" ry="5" fill="#fff8dc" opacity="0.9" />
      </g>

      <path className="fin-b" d="M80 60 L56 20 L72 20 L112 60 L72 100 L56 100 Z" fill={`url(#${g('fin')})`} />
      <path d="M58 47 L102 40 L102 80 L58 73 Z" fill="#45483f" />
      <path className="fin-a" d="M70 60 L42 12 L62 12 L104 60 L62 108 L42 108 Z" fill={`url(#${g('fin')})`} />

      <rect x="100" y="40" width="232" height="40" rx="5" fill={`url(#${g('body')})`} />
      <path d="M330 40 C372 42 404 50 420 60 C404 70 372 78 330 80 Z" fill={`url(#${g('nose')})`} />

      <g className="strake">
        <rect x="178" y="35" width="96" height="6" rx="2" fill={`url(#${g('fin')})`} />
        <rect x="178" y="79" width="96" height="6" rx="2" fill={`url(#${g('fin')})`} />
      </g>

      <g clipPath={`url(#${g('hull')})`}>
        <rect x="140" y="40" width="6" height="40" fill="#e0a03c" />
        <rect x="318" y="40" width="8" height="40" fill="#e0a03c" />
        <text className="missile-stencil" x="196" y="64" fontSize="12" fontWeight="700" fill="#eef0e6" fontFamily="Arial, sans-serif">
          {label}
        </text>
        <rect className="missile-sheen" x="90" y="34" width="340" height="9" fill="#ffffff" opacity="0.32" />
      </g>
    </svg>
  );
}
