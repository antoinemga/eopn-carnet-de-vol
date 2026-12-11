import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ecartKm, type CarteItem } from '../gen/carte';
import { Choices } from './Choices';
import { MapView, type Pin } from './MapView';

export interface CarteAnswer {
  ok: boolean;
  reponse: string;
  ms: number;
  format: 'saisie' | 'qcm';
  ecart?: number;
}

interface Props {
  it: CarteItem;
  /** Libellé en tête du panneau (compétence, compteur) */
  head: ReactNode;
  onAnswer: (a: CarteAnswer) => void;
  onNext: () => void;
  nextLabel: string;
}

/** Une question sur la carte : la carte à gauche, la consigne et la réponse à droite. Utilisée en vol et en revanche. */
export function CarteQuestion({ it, head, onAnswer, onNext, nextLabel }: Props) {
  const [chosen, setChosen] = useState<string | null>(null);
  const [pin, setPin] = useState<{ x: number; y: number } | null>(null);
  const [result, setResult] = useState<{ ok: boolean; ecart?: number; ms: number } | null>(null);
  const [now, setNow] = useState(Date.now());
  const t0 = useRef(Date.now());

  useEffect(() => {
    const iv = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(iv);
  }, []);

  const answer = (ok: boolean, reponse: string, ecart?: number) => {
    if (result) return;
    const ms = Date.now() - t0.current;
    setResult({ ok, ecart, ms });
    onAnswer({ ok, reponse, ms, format: it.mode === 'pin' ? 'saisie' : 'qcm', ecart: ecart === undefined ? undefined : Math.round(ecart) });
  };

  const pick = (c: string) => {
    if (chosen !== null) return;
    setChosen(c);
    answer(c === it.answerText, c);
  };

  const validatePin = () => {
    if (!it.target || !pin) return;
    const ecart = ecartKm(it.target, pin.x, pin.y);
    answer(ecart <= (it.toleranceKm ?? 0), `à ${Math.round(ecart)} km`, ecart);
  };

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.key !== 'Enter') return;
      if (result) {
        e.preventDefault();
        onNext();
      } else if (it.mode === 'pin' && pin) {
        e.preventDefault();
        validatePin();
      }
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  });

  const elapsed = result ? result.ms / 1000 : (now - t0.current) / 1000;
  const pins: Pin[] = [];
  if (pin) pins.push({ ...pin, kind: 'mine' });
  const showTarget = !!result && !!it.target && it.mode === 'pin';
  if (showTarget && it.target) pins.push({ x: it.target.x, y: it.target.y, kind: 'target' });

  return (
    <div className="run run-carte">
      <div className="carte-map">
        <MapView
          dots={it.show.dots || !!result}
          labels={showTarget}
          highlight={it.show.highlight ?? (showTarget ? it.target?.id : undefined)}
          route={it.show.route}
          pins={pins}
          ring={showTarget && it.target ? { x: it.target.x, y: it.target.y, r: it.toleranceKm ?? 0 } : undefined}
          onTap={it.mode === 'pin' && !result ? (x, y) => setPin({ x, y }) : undefined}
        />
      </div>
      <aside className="cadrans-side panel">
        <div className="run-head">
          <span className="mono muted">{head}</span>
          <span className="mono muted">{it.limitS} S CONSEILLÉES</span>
        </div>
        <div className={`timebar${elapsed > it.limitS ? ' late' : ''}`}>
          <div style={{ width: `${Math.max(0, 100 - (elapsed / it.limitS) * 100)}%` }} />
        </div>
        <h2 className="serif run-q">{it.prompt}</h2>
        {it.mode === 'qcm' ? (
          <Choices choices={it.choices ?? []} answer={it.answerText} chosen={chosen} onPick={pick} mono={it.skill !== 'ident'} />
        ) : (
          !result && (
            <button type="button" className="btn" disabled={!pin} onClick={validatePin}>
              {pin ? 'Valider ce point' : 'Touche la carte'}
            </button>
          )
        )}
        {result && (
          <div className="feedback pop">
            <span className={`feedback-title ${result.ok ? 'ok' : 'bad'}`}>
              {it.mode === 'pin'
                ? `${result.ok ? 'Dans la zone' : 'Hors zone'} : à ${Math.round(result.ecart ?? 0)} km`
                : result.ok
                  ? `Juste : ${(result.ms / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} s`
                  : `Non : ${it.answerText}`}
            </span>
            <p className="feedback-text">{it.why}</p>
            <button type="button" className="btn small" onClick={onNext} autoFocus>
              {nextLabel}
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
