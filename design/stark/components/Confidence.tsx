import { signal } from '../feedback';

export type Confiance = 'sur' | 'hesitant' | 'hasard';

const OPTS: { v: Confiance; label: string; key: string }[] = [
  { v: 'sur', label: 'Sûr', key: '1' },
  { v: 'hesitant', label: 'Hésitant', key: '2' },
  { v: 'hasard', label: 'Au hasard', key: '3' },
];

/**
 * Confiance déclarée AVANT de voir la correction. Elle sert deux fois :
 * le débriefing de calibration (« sûr mais faux » = priorité n° 1)
 * et l'ordonnanceur (un « juste au hasard » revient vite).
 */
export function ConfidencePicker({ value, onChange }: { value: Confiance | null; onChange: (c: Confiance) => void }) {
  return (
    <div className="conf" role="radiogroup" aria-label="Ta confiance">
      <span className="cap conf-q">Ta confiance</span>
      {OPTS.map((o) => (
        <button
          key={o.v}
          type="button"
          role="radio"
          aria-checked={value === o.v}
          className={`conf-b conf-${o.v}`}
          onClick={() => {
            signal('tick');
            onChange(o.v);
          }}
        >
          <span className="mono conf-k">{o.key}</span>
          {o.label}
        </button>
      ))}
    </div>
  );
}
