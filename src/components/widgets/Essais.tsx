// Widgets de leçon « codage-sprint » et « barrage-planche » : essais courts, sans enregistrement au journal.
// Ils font sentir l'exercice avant l'entraînement noté (planche 06, S'entraîner).

import { useEffect, useMemo, useRef, useState } from 'react';
import { corriger, makePlanche } from '../../gen/barrage';
import { makeSprint } from '../../gen/codage';
import { newSeed } from '../../lib/rng';
import { Glyphe } from '../../screens/Codage';
import { Signe } from '../../screens/Barrage';
import '../../screens/barrage.css';
import '../../screens/codage.css';
import './widgets.css';

function useChrono(actif: boolean, dureeS: number, onFin: () => void) {
  const [reste, setReste] = useState(dureeS);
  const fin = useRef(onFin);
  fin.current = onFin;
  useEffect(() => {
    if (!actif) return;
    const t0 = Date.now();
    const iv = setInterval(() => {
      const r = Math.max(0, dureeS - (Date.now() - t0) / 1000);
      setReste(r);
      if (r <= 0) {
        clearInterval(iv);
        fin.current();
      }
    }, 200);
    return () => clearInterval(iv);
  }, [actif, dureeS]);
  return reste;
}

export function CodageEssai({ echelon = 1, dureeS = 45, retourImmediat = true }: { echelon?: number; dureeS?: number; retourImmediat?: boolean }) {
  const [graine, setGraine] = useState(newSeed);
  const sp = useMemo(() => makeSprint('codage-symboles', echelon, graine), [echelon, graine]);
  const [phase, setPhase] = useState<'pret' | 'go' | 'fin'>('pret');
  const [i, setI] = useState(0);
  const [tape, setTape] = useState('');
  const [score, setScore] = useState({ j: 0, n: 0 });
  const [flash, setFlash] = useState<'' | 'ok' | 'bad'>('');
  const reste = useChrono(phase === 'go', dureeS, () => setPhase('fin'));
  const it = sp.code(i);

  const saisir = (c: string) => {
    if (phase !== 'go') return;
    if (c === '⌫') return setTape((x) => x.slice(0, -1));
    const v = tape + c;
    if (v.length < it.reponse.length) return setTape(v);
    const ok = v === it.reponse;
    setScore((s) => ({ j: s.j + (ok ? 1 : 0), n: s.n + 1 }));
    if (retourImmediat) {
      setFlash(ok ? 'ok' : 'bad');
      setTimeout(() => setFlash(''), 250);
    }
    setTape('');
    setI((k) => k + 1);
  };

  useEffect(() => {
    if (phase !== 'go') return;
    const on = (e: KeyboardEvent) => {
      if (/^[1-9]$/.test(e.key)) saisir(e.key);
      else if (e.key === 'Backspace') saisir('⌫');
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  });

  return (
    <div className={`wg-essai cod${flash ? ` flash-${flash}` : ''}`}>
      {phase === 'pret' && (
        <div className="wg-pret">
          <span className="mono muted">{dureeS} S · CLÉ VISIBLE · RIEN N’EST NOTÉ</span>
          <button type="button" className="btn small" onClick={() => setPhase('go')}>
            Lancer l’essai
          </button>
        </div>
      )}
      {phase === 'go' && sp.cle && (
        <>
          <div className="wg-head mono">
            <span className="muted">{score.j} JUSTE{score.j > 1 ? 'S' : ''}</span>
            <span className="accent">{Math.ceil(reste)} S</span>
          </div>
          <div className="cod-cle" style={{ ['--n' as string]: sp.cle.table.length }}>
            {sp.cle.table.map((x) => (
              <div key={x.s} className="cod-case">
                <span className="cod-s">
                  <Glyphe s={x.s} size={24} />
                </span>
                <span className="mono cod-d">{x.d}</span>
              </div>
            ))}
          </div>
          <div className="cod-code" key={i}>
            {it.code.map((s, k) => (
              <span key={k} className="cod-sym">
                <Glyphe s={s} size={48} />
              </span>
            ))}
          </div>
          <div className="cod-pad">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫'].map((c) => (
              <button key={c} type="button" className={`cod-k mono${c === '⌫' ? ' del' : ''}`} onPointerDown={(e) => (e.preventDefault(), saisir(c))}>
                {c}
              </button>
            ))}
          </div>
        </>
      )}
      {phase === 'fin' && (
        <div className="wg-pret">
          <span className="serif wg-score">
            {score.j} code{score.j > 1 ? 's' : ''} juste{score.j > 1 ? 's' : ''} sur {score.n} en {dureeS} s
          </span>
          <span className="mono muted">SOIT {Math.round((score.j * 60) / dureeS)} PAR MINUTE · L’ENTRAÎNEMENT NOTÉ EST DANS S’ENTRAÎNER</span>
          <button
            type="button"
            className="btn ghost small"
            onClick={() => {
              setGraine(newSeed());
              setI(0);
              setScore({ j: 0, n: 0 });
              setPhase('go');
            }}
          >
            Refaire avec une autre clé
          </button>
        </div>
      )}
    </div>
  );
}

export function BarrageEssai({ echelon = 1, dureeS = 45 }: { echelon?: number; dureeS?: number }) {
  const [graine, setGraine] = useState(newSeed);
  const p = useMemo(() => makePlanche(echelon, graine, 10, 8), [echelon, graine]);
  const [phase, setPhase] = useState<'pret' | 'go' | 'fin'>('pret');
  const [b, setB] = useState<Set<number>>(new Set());
  const reste = useChrono(phase === 'go', dureeS, () => setPhase('fin'));
  const bil = phase === 'fin' ? corriger(p, b, dureeS) : null;
  const toggle = (i: number) =>
    phase === 'go' &&
    setB((s) => {
      const n = new Set(s);
      if (n.has(i)) n.delete(i);
      else n.add(i);
      return n;
    });
  const etat = (i: number) => {
    if (phase !== 'fin') return b.has(i) ? ' barree' : '';
    const c = p.cases[i];
    return c.cible ? (b.has(i) ? ' juste' : ' omise') : b.has(i) ? ' fausse' : '';
  };
  return (
    <div className="wg-essai bar">
      <div className="wg-head mono">
        <span className="muted">{p.consigne.toUpperCase()}</span>
        {phase === 'go' && <span className="accent">{Math.ceil(reste)} S</span>}
      </div>
      {phase === 'pret' ? (
        <div className="wg-pret">
          <span className="mono muted">80 CASES · {dureeS} S · RIEN N’EST NOTÉ</span>
          <button type="button" className="btn small" onClick={() => setPhase('go')}>
            Lancer l’essai
          </button>
        </div>
      ) : (
        <div className={`bar-grille wg-grille${phase === 'fin' ? ' fin' : ''}`} style={{ ['--c' as string]: p.cols }}>
          {p.cases.map((c, i) => (
            <button key={i} type="button" className={`bar-case${etat(i)}`} onPointerDown={(e) => (e.preventDefault(), toggle(i))}>
              <Signe v={c.v} />
            </button>
          ))}
        </div>
      )}
      {phase === 'go' && (
        <button type="button" className="btn ghost small wg-fini" onClick={() => setPhase('fin')}>
          J’ai fini
        </button>
      )}
      {bil && (
        <div className="wg-pret">
          <span className="serif wg-score">
            {bil.J} sur {bil.J + bil.O} barrées, {bil.F} fausse{bil.F > 1 ? 's' : ''} alarme{bil.F > 1 ? 's' : ''}
          </span>
          <span className="mono muted">ENTOURÉES : LES OMISSIONS · EN ROUGE : LES FAUSSES ALARMES</span>
          <button
            type="button"
            className="btn ghost small"
            onClick={() => {
              setGraine(newSeed());
              setB(new Set());
              setPhase('go');
            }}
          >
            Nouvelle planche
          </button>
        </div>
      )}
    </div>
  );
}
