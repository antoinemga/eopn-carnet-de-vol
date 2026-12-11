import { signal } from '../feedback';

export type Confiance = 'sur' | 'hesitant' | 'hasard';

const OPTS: { v: Confiance; label: string }[] = [
  { v: 'sur', label: 'Sûr' },
  { v: 'hesitant', label: 'Hésitant' },
  { v: 'hasard', label: 'Au hasard' },
];

/**
 * Confiance déclarée AVANT de voir la correction. Elle sert deux fois :
 * le débriefing de calibration (« sûr mais faux » = priorité n° 1)
 * et l'ordonnanceur (un « juste au hasard » revient vite).
 * Pas de raccourci chiffré : les chiffres 1 à 4 choisissent déjà les réponses des QCM.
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
          {o.label}
        </button>
      ))}
    </div>
  );
}
