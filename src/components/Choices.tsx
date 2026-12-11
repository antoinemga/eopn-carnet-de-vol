import { useEffect } from 'react';
import './exercise.css';

interface Props {
  choices: string[];
  answer: string;
  chosen: string | null;
  onPick: (c: string) => void;
  mono?: boolean;
}

/** Réponses à choisir, au doigt ou au clavier (touches 1 à 4). Rien ne trahit la réponse avant le choix. */
export function Choices({ choices, answer, chosen, onPick, mono = true }: Props) {
  useEffect(() => {
    if (chosen !== null) return;
    const on = (e: KeyboardEvent) => {
      const i = Number(e.key) - 1;
      if (i >= 0 && i < choices.length) onPick(choices[i]);
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [choices, chosen, onPick]);

  return (
    <div className="choices">
      {choices.map((c, i) => {
        const state = chosen === null ? '' : c === answer ? 'ok' : c === chosen ? 'bad' : 'off';
        return (
          <button key={c} type="button" className={`choice ${state}${mono ? ' mono' : ''}`} onClick={() => chosen === null && onPick(c)} disabled={chosen !== null}>
            <span className="choice-key mono">{i + 1}</span>
            <span className="choice-label">{c}</span>
          </button>
        );
      })}
    </div>
  );
}
