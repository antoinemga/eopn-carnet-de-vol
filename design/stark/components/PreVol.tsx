import { useEffect, useMemo, useState } from 'react';
import { signal } from '../feedback';

export interface LignePreVol {
  /** Ce qui est vérifié, en capitales courtes : « RÉVISIONS DU JOUR ». */
  label: string;
  /** L'état réel lu dans l'appli : « 12 DUES », « HORS LIGNE OK ». Jamais un état inventé. */
  etat: string;
  /** Met l'état en laiton (à traiter) plutôt qu'en holo (nominal). */
  attention?: boolean;
}

/** Fond de carte facultatif : tracé et points dans un même repère (viewBox). */
export interface CartePreVol {
  viewBox: string;
  path: string;
  points: { x: number; y: number }[];
}

const CLE_SESSION = 'eopn.stark.prevol';
const CLE_JOUR = 'eopn.stark.prevol.jour';

/**
 * Séquence de mise en route. Deux versions :
 * - longue (≈ 3,4 s) au premier lancement du jour : contact, autotest des instruments, carte, prêt ;
 * - courte (≈ 1,2 s) aux lancements suivants du même jour ; rien du tout si déjà vue dans la session.
 * Toujours interrompue par un toucher ou une touche ; absente si l'utilisateur a demandé moins d'animations.
 * Les lignes disent l'état réel de l'appli (révisions dues, sauvegarde, hors ligne) : c'est un tableau de bord.
 * La fin est un « iris » : l'anneau de l'instrument s'ouvre et découvre l'appli, déjà interactive dessous.
 */
export function PreVol({ lignes, titre = 'Mise en route', carte, force }: { lignes: LignePreVol[]; titre?: string; carte?: CartePreVol; force?: 'longue' | 'courte' }) {
  const mode = useMemo<'longue' | 'courte' | 'aucune'>(() => {
    if (force) return force;
    try {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return 'aucune';
      if (sessionStorage.getItem(CLE_SESSION) === '1') return 'aucune';
      const jour = new Date().toLocaleDateString('fr-CA');
      return localStorage.getItem(CLE_JOUR) === jour ? 'courte' : 'longue';
    } catch {
      return 'aucune';
    }
  }, [force]);
  const longue = mode === 'longue';
  // Horloge de la séquence (ms) : un seul état, les étapes s'en déduisent.
  const D = longue ? { lignes: 1250, pas: 150, pret: 2650, iris: 2950, fin: 3500 } : { lignes: 250, pas: 60, pret: 650, iris: 800, fin: 1250 };
  const [t, setT] = useState(0);
  const [parti, setParti] = useState(mode === 'aucune');

  useEffect(() => {
    if (mode === 'aucune') return;
    try {
      sessionStorage.setItem(CLE_SESSION, '1');
      localStorage.setItem(CLE_JOUR, new Date().toLocaleDateString('fr-CA'));
    } catch {
      /* navigation privée : on rejouera, sans gravité */
    }
    const t0 = performance.now();
    let raf = 0;
    let dernierTick = -1;
    const boucle = () => {
      const e = performance.now() - t0;
      setT(e);
      const n = Math.floor((e - D.lignes) / D.pas);
      if (n >= 0 && n < lignes.length && n !== dernierTick) {
        dernierTick = n;
        signal('tick');
      }
      if (e >= D.fin) setParti(true);
      else raf = requestAnimationFrame(boucle);
    };
    raf = requestAnimationFrame(boucle);
    // Sauter : on saute directement à l'ouverture de l'iris.
    const sauter = () => {
      cancelAnimationFrame(raf);
      setT(D.iris);
      window.setTimeout(() => setParti(true), 420);
    };
    window.addEventListener('keydown', sauter, { once: true });
    window.addEventListener('pointerdown', sauter, { once: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', sauter);
      window.removeEventListener('pointerdown', sauter);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  if (parti) return null;
  const n = Math.max(0, Math.min(lignes.length, Math.floor((t - D.lignes) / D.pas) + 1));
  const pret = t >= D.pret;
  const iris = t >= D.iris;
  const heure = new Date().toLocaleTimeString('fr-FR');
  const date = new Date().toLocaleDateString('fr-FR');
  // Rayons des légendes en orbite (ordinateur) : réparties à droite de l'instrument.
  const ang = (i: number) => -54 + (108 / Math.max(1, lignes.length - 1)) * i;
  return (
    <div className={`prevol prevol-${mode}${pret ? " pret" : ""}${iris ? " iris" : ""}`} role="status" aria-live="polite" aria-label={titre}>
      <div className="prevol-grille" aria-hidden="true" />
      <svg className="prevol-cadre" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <path d="M2 9 V2 H9 M91 2 H98 V9 M98 91 V98 H91 M9 98 H2 V91" pathLength={1} />
      </svg>
      <div className="prevol-coins mono" aria-hidden="true">
        <span>EOPN · CARNET DE VOL</span>
        <span>{date} · {heure}</span>
        <span>{longue ? 'MISE EN ROUTE COMPLÈTE' : 'MISE EN ROUTE RAPIDE'}</span>
        <span>SYSTÈME STARK</span>
      </div>
      <div className="prevol-scene">
        <svg className="prevol-inst" viewBox="-200 -200 400 400" aria-hidden="true">
          <line x1="-1400" y1="0" x2="-200" y2="0" className="prevol-fil" pathLength={1} />
          <line x1="200" y1="0" x2="1400" y2="0" className="prevol-fil d" pathLength={1} />
          {carte && longue && (
            <g className="prevol-carte">
              <svg x="-140" y="-140" width="280" height="280" viewBox={carte.viewBox} preserveAspectRatio="xMidYMid meet">
                <path d={carte.path} className="prevol-france" pathLength={1} />
                {carte.points.map((p, i) => (
                  <circle key={i} cx={p.x} cy={p.y} r={10} className="prevol-pt" style={{ animationDelay: `${1450 + i * 45}ms` }} />
                ))}
              </svg>
            </g>
          )}
          <g className="prevol-balayage">
            <path d="M0 0 L0 -168 A168 168 0 0 1 97 -137 Z" />
          </g>
          <line x1="-190" y1="0" x2="190" y2="0" className="prevol-horizon" pathLength={1} />
          <circle r="170" className="prevol-ring r2" pathLength={1} />
          <g className="prevol-ticks">
            {Array.from({ length: 72 }, (_, i) => (
              <line key={i} x1="0" y1={i % 6 === 0 ? -170 : -164} x2="0" y2="-158" transform={`rotate(${i * 5})`} style={{ animationDelay: `${(longue ? 450 : 60) + i * (longue ? 9 : 3)}ms` }} />
            ))}
          </g>
          {/* Rose des caps : elle tourne et se cale sur le nord, avec un léger dépassement. */}
          <g className="prevol-rose">
            <circle r="184" className="prevol-ring r1" pathLength={1} />
            {Array.from({ length: 36 }, (_, i) => (
              <line key={i} x1="0" y1="-184" x2="0" y2={i % 3 === 0 ? -194 : -189} />
            ))}
            {['N', '3', '6', 'E', '12', '15', 'S', '21', '24', 'O', '30', '33'].map((l, i) => (
              <text key={l} x="0" y="-201" transform={`rotate(${i * 30})`} className={i % 3 === 0 ? 'card' : ''}>
                {l}
              </text>
            ))}
          </g>
          {/* Jauges : un arc par ligne de la check-list, rempli quand la ligne est validée. */}
          {longue &&
            lignes.map((l, i) => {
              const a0 = ((ang(i) - 8) * Math.PI) / 180;
              const a1 = ((ang(i) + 8) * Math.PI) / 180;
              const R = 222;
              return (
                <path
                  key={l.label}
                  d={`M${R * Math.cos(a0)} ${R * Math.sin(a0)} A${R} ${R} 0 0 1 ${R * Math.cos(a1)} ${R * Math.sin(a1)}`}
                  className={`prevol-arc${i < n ? ' on' : ''}${l.attention ? ' att' : ''}`}
                  pathLength={1}
                />
              );
            })}
          <g className="prevol-aiguille">
            <path d="M0 14 L-3 0 L0 -150 L3 0 Z" />
            <circle r="7" />
          </g>
        </svg>
        <div className="prevol-centre">
          <span className={`prevol-mark serif${pret ? ' on' : ''}`}>EOPN</span>
          <span className="prevol-sub mono">{pret ? 'PRÊT' : titre.toUpperCase()}</span>
        </div>
        {longue && (
          <ol className="prevol-orbite mono" aria-hidden="true">
            {lignes.map((l, i) => (
              <li key={l.label} className={i < n ? 'on' : ''} style={{ ['--a' as string]: `${ang(i)}deg` }}>
                <span>{l.label}</span>
                <b className={l.attention ? 'att' : ''}>{l.etat}</b>
              </li>
            ))}
          </ol>
        )}
      </div>
      <ol className={`prevol-list mono${longue ? ' avec-orbite' : ''}`}>
        {lignes.map((l, i) => (
          <li key={l.label} className={i < n ? 'on' : ''}>
            <span>{l.label}</span>
            <span className="prevol-dots" aria-hidden="true" />
            <b className={l.attention ? 'att' : ''}>{l.etat}</b>
          </li>
        ))}
      </ol>
      <span className="prevol-skip mono">Touche pour passer</span>
    </div>
  );
}
