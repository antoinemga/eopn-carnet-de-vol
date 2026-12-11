import { useRef } from 'react';
import { signal } from '../../stark/feedback';

interface Props {
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
  label: string;
  /** Degrés de rotation par unité. */
  degPerUnit?: number;
  size?: number;
}

/** Bouton rotatif (calage). Glisser en tournant, molette, flèches du clavier ou boutons ±. */
export function Knob({ value, min, max, onChange, label, degPerUnit = 14, size = 132 }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<{ a: number; v: number } | null>(null);
  const clamp = (v: number) => Math.max(min, Math.min(max, v));
  const set = (v: number) => {
    const c = clamp(Math.round(v));
    if (c !== value) {
      onChange(c);
      signal('tick');
    }
  };
  const angle = (e: { clientX: number; clientY: number }) => {
    const r = ref.current!.getBoundingClientRect();
    return (Math.atan2(e.clientX - (r.left + r.width / 2), -(e.clientY - (r.top + r.height / 2))) * 180) / Math.PI;
  };
  return (
    <div className="knob-wrap">
      <button type="button" className="knob-step" aria-label="Diminuer le calage" onClick={() => set(value - 1)}>
        −
      </button>
      <div
        ref={ref}
        className="knob"
        style={{ width: size, height: size }}
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-valuetext={`${value} hectopascals`}
        onPointerDown={(e) => {
          (e.target as Element).setPointerCapture(e.pointerId);
          drag.current = { a: angle(e), v: value };
        }}
        onPointerMove={(e) => {
          if (!drag.current) return;
          let d = angle(e) - drag.current.a;
          if (d > 180) d -= 360;
          if (d < -180) d += 360;
          const nv = drag.current.v + d / degPerUnit;
          set(nv);
          if (Math.abs(d) > 90) drag.current = { a: angle(e), v: clamp(Math.round(nv)) };
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
        onWheel={(e) => set(value + (e.deltaY < 0 ? 1 : -1))}
        onKeyDown={(e) => {
          const pas: Record<string, number> = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 5, PageDown: -5 };
          if (pas[e.key]) {
            e.preventDefault();
            set(value + pas[e.key]);
          }
        }}
      >
        <svg viewBox="0 0 100 100" style={{ transform: `rotate(${(value - min) * degPerUnit}deg)` }} aria-hidden="true">
          <defs>
            <radialGradient id="knob-g" cx="0.4" cy="0.35" r="0.8">
              <stop offset="0" stopColor="#4a4d54" />
              <stop offset="1" stopColor="#131417" />
            </radialGradient>
          </defs>
          <circle cx="50" cy="50" r="46" fill="url(#knob-g)" stroke="#000" />
          {Array.from({ length: 36 }, (_, i) => (
            <line key={i} x1="50" y1="5" x2="50" y2="11" stroke="#6b6f78" strokeWidth="1.6" transform={`rotate(${i * 10} 50 50)`} />
          ))}
          <circle cx="50" cy="50" r="30" fill="none" stroke="#2b2d32" />
          <path d="M50 18 L50 34" stroke="var(--accent)" strokeWidth="3.2" strokeLinecap="round" />
        </svg>
      </div>
      <button type="button" className="knob-step" aria-label="Augmenter le calage" onClick={() => set(value + 1)}>
        +
      </button>
    </div>
  );
}
