import { useEffect, useState } from 'react';
import { signal } from '../feedback';

export interface LignePreVol {
  /** Ce qui est vérifié, en capitales courtes : « RÉVISIONS DU JOUR ». */
  label: string;
  /** L'état réel lu dans l'appli : « 12 DUES », « HORS LIGNE OK ». Jamais un état inventé. */
  etat: string;
  /** Met l'état en laiton (à traiter) plutôt qu'en holo (nominal). */
  attention?: boolean;
}

const CLE = 'eopn.stark.prevol';
const PAS = 170; // une ligne toutes les 170 ms
const TENUE = 380; // le temps de lire « PRÊT » avant que le voile se lève

/**
 * Séquence de pré-vol : une check-list de 4 à 6 lignes qui s'allument, puis le voile se lève.
 * Une fois par session (sessionStorage), sautée si l'utilisateur a demandé moins d'animations,
 * interrompue par un clic, une touche ou un toucher. Durée totale ≈ 1,6 s pour 5 lignes.
 * Les lignes doivent dire l'état réel de l'appli (révisions dues, données hors ligne, synchro) :
 * c'est un tableau de bord utile, pas un décor.
 */
export function PreVol({ lignes, titre = 'Pré-vol' }: { lignes: LignePreVol[]; titre?: string }) {
  const [vu] = useState(() => {
    try {
      return sessionStorage.getItem(CLE) === '1' || matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch {
      return true;
    }
  });
  const [n, setN] = useState(0);
  const [fin, setFin] = useState(vu);
  const [parti, setParti] = useState(vu);

  useEffect(() => {
    if (vu) return;
    try {
      sessionStorage.setItem(CLE, '1');
    } catch {
      /* navigation privée : on rejouera, sans gravité */
    }
    const ids: number[] = [];
    lignes.forEach((_, i) =>
      ids.push(
        window.setTimeout(() => {
          setN(i + 1);
          signal('tick');
        }, 120 + i * PAS),
      ),
    );
    ids.push(window.setTimeout(() => setFin(true), 120 + lignes.length * PAS + TENUE));
    const stop = () => setFin(true);
    window.addEventListener('keydown', stop);
    window.addEventListener('pointerdown', stop);
    return () => {
      ids.forEach(clearTimeout);
      window.removeEventListener('keydown', stop);
      window.removeEventListener('pointerdown', stop);
    };
  }, [vu, lignes]);

  useEffect(() => {
    if (!fin || parti) return;
    const t = window.setTimeout(() => setParti(true), 420);
    return () => clearTimeout(t);
  }, [fin, parti]);

  if (parti) return null;
  return (
    <div className={`prevol${fin ? ' out' : ''}`} role="status" aria-live="polite">
      <div className="prevol-box">
        <span className="cap accent">{titre}</span>
        <ol className="prevol-list mono">
          {lignes.map((l, i) => (
            <li key={l.label} className={i < n ? 'on' : ''}>
              <span>{l.label}</span>
              <span className="prevol-dots" aria-hidden="true" />
              <b className={l.attention ? 'att' : ''}>{l.etat}</b>
            </li>
          ))}
        </ol>
        <p className={`prevol-go serif${n >= lignes.length ? ' on' : ''}`}>Prêt.</p>
        <span className="prevol-skip mono">Touche pour passer</span>
      </div>
    </div>
  );
}
