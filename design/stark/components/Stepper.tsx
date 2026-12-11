interface Props {
  steps: string[];
  current: number;
  onPick?: (i: number) => void;
  /** Étapes déjà franchies : cliquables pour revenir. */
  done?: number;
}

/** Fil d'une leçon Découverte : 5 étapes nommées, une ligne qui se trace. */
export function Stepper({ steps, current, onPick, done = current }: Props) {
  return (
    <div className="stepper-wrap">
    <ol className="stepper" style={{ ['--n' as string]: steps.length, ['--k' as string]: current }}>
      {steps.map((s, i) => (
        <li key={i} className={i === current ? 'on' : i <= done ? 'done' : ''}>
          <button type="button" disabled={i > done || !onPick} onClick={() => onPick?.(i)} aria-current={i === current ? 'step' : undefined}>
            <span className="mono step-n">{String(i + 1).padStart(2, '0')}</span>
            <span className="step-l">{s}</span>
          </button>
        </li>
      ))}
    </ol>
      <p className="stepper-mob" aria-hidden="true">
        <span className="mono accent">
          {String(current + 1).padStart(2, '0')} / {String(steps.length).padStart(2, '0')}
        </span>{' '}
        <span className="step-l">{steps[current]}</span>
      </p>
    </div>
  );
}
