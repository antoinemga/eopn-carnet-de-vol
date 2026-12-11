import type { ReactNode } from 'react';

interface Props {
  /** 0 à 1 */
  value: number;
  size?: number;
  stroke?: number;
  tone?: 'accent' | 'holo' | 'ok' | 'bad';
  children?: ReactNode;
  label?: string;
  /** Graduations tous les 1/ticks. 0 = aucune. */
  ticks?: number;
}

/** Anneau de progression (mission du jour, chrono, maîtrise). Le centre porte la valeur à lire. */
export function RingGauge({ value, size = 120, stroke = 3, tone = 'accent', children, label, ticks = 20 }: Props) {
  const r = 50 - stroke - 4;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  const marks = [];
  for (let i = 0; i < ticks; i++) {
    const a = (i / ticks) * Math.PI * 2;
    const r1 = 50 - 1.5;
    const r2 = i % 5 === 0 ? 50 - 4.5 : 50 - 3;
    marks.push(
      <line key={i} x1={50 + r1 * Math.sin(a)} y1={50 - r1 * Math.cos(a)} x2={50 + r2 * Math.sin(a)} y2={50 - r2 * Math.cos(a)} />,
    );
  }
  return (
    <div className={`ring ring-${tone}`} style={{ width: size, height: size }} role="img" aria-label={label ?? `${Math.round(v * 100)} %`}>
      <svg viewBox="0 0 100 100">
        <g className="ring-ticks">{marks}</g>
        <circle className="ring-track" cx="50" cy="50" r={r} strokeWidth={stroke} />
        <circle
          className="ring-val"
          cx="50"
          cy="50"
          r={r}
          strokeWidth={stroke}
          strokeDasharray={c}
          strokeDashoffset={c * (1 - v)}
          transform="rotate(-90 50 50)"
        />
      </svg>
      {children && <div className="ring-center">{children}</div>}
    </div>
  );
}
