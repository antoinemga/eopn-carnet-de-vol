import type { ReactNode } from 'react';
import { signal } from '../feedback';

interface Props {
  id: string;
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (v: number) => void;
  format?: (v: number) => ReactNode;
  /** Graduations majeures (valeurs). */
  marks?: number[];
  disabled?: boolean;
}

/** Curseur gradué façon règle de plan. La valeur est lue en Plex Mono au-dessus du pouce. */
export function HoloRange({ id, label, min, max, step, value, onChange, format, marks = [], disabled }: Props) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <div className="hrange" style={{ ['--p' as string]: `${pct}%` }}>
      <label htmlFor={id} className="cap hrange-l">
        {label}
      </label>
      <div className="hrange-track">
        <output htmlFor={id} className="mono hrange-out">
          {format ? format(value) : value}
        </output>
        <input
          id={id}
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          disabled={disabled}
          onChange={(e) => {
            onChange(Number(e.target.value));
            signal('tick');
          }}
        />
        <div className="hrange-ruler" aria-hidden="true">
          {marks.map((m) => (
            <span key={m} style={{ left: `${((m - min) / (max - min)) * 100}%` }}>
              <i />
              <b className="mono">{format ? format(m) : m}</b>
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
