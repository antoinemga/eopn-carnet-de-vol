import type { KeyboardEvent } from 'react';
import { CIBLE, type Jauge } from '../preparation';
import { Readout } from './Readout';

// Tableau de préparation : trois pièces.
// - JaugeTape : la jauge verticale d'une épreuve, façon page moteurs d'un poste de pilotage (Carnet).
// - LigneJauge : la version compacte en une ligne, pour la tête d'une planche (remplace « Niveau par compétence »).
// - Tendance : la courbe des 14 derniers jours, jours sans séance laissés vides.

const fr1 = (x: number) => x.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
/** Position verticale d'un échelon (1 en bas, 5 en haut) dans une jauge de hauteur h. */
const y = (e: number, h: number, pad = 6) => pad + (h - 2 * pad) * (1 - (e - 1) / 4);

export function Delta({ jauge }: { jauge: Jauge }) {
  if (jauge.mesure === 'aucune' || jauge.ref.suivi === 'hors-appli') return <span className="prep-delta faint">—</span>;
  if (jauge.delta === null) return <span className="prep-delta faint">nouvelle</span>;
  const d = jauge.delta;
  const sens = d > 0.05 ? 'monte' : d < -0.05 ? 'baisse' : 'stable';
  return (
    <span className={`prep-delta ${sens}`} aria-label={`${sens === 'stable' ? 'stable' : `${sens} de ${fr1(Math.abs(d))}`} en 14 jours`}>
      <svg viewBox="0 0 10 10" aria-hidden="true">
        {sens === 'stable' ? <path d="M1 5h8M6 2l3 3-3 3" /> : sens === 'monte' ? <path d="M2 8l6-6M3 2h5v5" /> : <path d="M2 2l6 6M3 8h5V3" />}
      </svg>
      {sens === 'stable' ? '0,0' : `${d > 0 ? '+' : '−'}${fr1(Math.abs(d))}`}
    </span>
  );
}

/** Jauge verticale. Remplissage = échelon ; trait doré = cible ; chevron creux = il y a 14 jours. */
export function JaugeTape({
  jauge,
  choisie,
  onChoisir,
  index,
  tabIndex,
  onKeyDown,
}: {
  jauge: Jauge;
  choisie: boolean;
  onChoisir: () => void;
  index: number;
  tabIndex: number;
  onKeyDown: (e: KeyboardEvent<HTMLButtonElement>) => void;
}) {
  const H = 132;
  const { echelon, echelonAvant, mesure, ref } = jauge;
  const hors = ref.suivi === 'hors-appli';
  const atteint = echelon !== null && echelon >= CIBLE;
  const etiquette = hors
    ? `${ref.court}, ${ref.id}, se prépare hors de l’appli`
    : echelon === null
      ? `${ref.court}, ${ref.id}, pas encore mesuré`
      : `${ref.court}, ${ref.id}, échelon ${fr1(echelon)} sur 5, mesure ${mesure}`;
  return (
    <button
      type="button"
      className={`prep-tape press${choisie ? ' on' : ''}${hors ? ' hors' : ''} m-${mesure}${atteint ? ' atteint' : ''}`}
      style={{ ['--i' as string]: index }}
      onClick={onChoisir}
      onKeyDown={onKeyDown}
      tabIndex={tabIndex}
      aria-pressed={choisie}
      aria-label={etiquette}
    >
      <svg viewBox={`0 0 36 ${H}`} className="prep-tape-svg" aria-hidden="true">
        <defs>
          <pattern id={`hach-${ref.id}`} width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="4" className="prep-hach" />
          </pattern>
        </defs>
        <rect x="11" y="6" width="14" height={H - 12} className="prep-fut" />
        {[1, 2, 3, 4, 5].map((e) => (
          <g key={e}>
            <line x1="5" x2="10" y1={y(e, H)} y2={y(e, H)} className="prep-grad" />
            <line x1="26" x2="31" y1={y(e, H)} y2={y(e, H)} className="prep-grad" />
          </g>
        ))}
        {echelon !== null && (
          <rect
            x="11"
            width="14"
            y={y(echelon, H)}
            height={y(1, H) - y(echelon, H) + 0.01}
            className="prep-rempli"
            fill={mesure === 'fragile' ? `url(#hach-${ref.id})` : undefined}
          />
        )}
        {!hors && <line x1="3" x2="33" y1={y(CIBLE, H)} y2={y(CIBLE, H)} className="prep-cible" />}
        {echelonAvant !== null && <path d={`M27 ${y(echelonAvant, H)} l6 -4 v8 z`} className="prep-avant" />}
      </svg>
      <span className="prep-tape-v mono">
        {hors ? (
          <span className="faint">hors</span>
        ) : echelon === null ? (
          <span className="faint">—</span>
        ) : (
          <Readout valeur={echelon} format={fr1} duree={520} />
        )}
      </span>
      <Delta jauge={jauge} />
      <span className="prep-tape-nom">{ref.court}</span>
      <span className="prep-tape-id mono faint">{ref.id.slice(5)}</span>
    </button>
  );
}

/** Courbe des 14 derniers jours. Les jours sans séance coupent la ligne : on ne relie pas ce qui n'a pas été mesuré. */
export function Tendance({ serie, largeur = 280, hauteur = 72 }: { serie: (number | null)[]; largeur?: number; hauteur?: number }) {
  const n = serie.length;
  const px = (i: number) => 6 + ((largeur - 12) * i) / (n - 1);
  const py = (e: number) => y(e, hauteur, 8);
  const morceaux: string[] = [];
  let cur = '';
  serie.forEach((v, i) => {
    if (v === null) {
      if (cur) morceaux.push(cur);
      cur = '';
    } else cur += `${cur ? 'L' : 'M'}${px(i).toFixed(1)} ${py(v).toFixed(1)}`;
  });
  if (cur) morceaux.push(cur);
  return (
    <svg viewBox={`0 0 ${largeur} ${hauteur}`} className="prep-tend" role="img" aria-label="Échelon moyen par jour sur 14 jours">
      {[1, 2, 3, 4, 5].map((e) => (
        <line key={e} x1="0" x2={largeur} y1={py(e)} y2={py(e)} className={e === CIBLE ? 'prep-cible' : 'prep-grille'} />
      ))}
      {morceaux.map((d, i) => (
        <path key={i} d={d} className="prep-tend-l" />
      ))}
      {serie.map((v, i) =>
        v === null ? (
          <circle key={i} cx={px(i)} cy={hauteur - 3} r="1.2" className="prep-tend-vide" />
        ) : (
          <circle key={i} cx={px(i)} cy={py(v)} r="2.4" className="prep-tend-p" />
        ),
      )}
      <text x={largeur - 2} y={py(CIBLE) - 4} className="prep-tend-t" textAnchor="end">
        cible {CIBLE}
      </text>
    </svg>
  );
}

/** Version compacte, une ligne par épreuve : ce qui remplace les tableaux de tirets en tête de planche. */
export function LigneJauge({ jauge, onLancer, onPourquoi }: { jauge: Jauge; onLancer: () => void; onPourquoi?: () => void }) {
  const { ref, echelon, echelonAvant, mesure, action } = jauge;
  const pc = (e: number) => `${((e - 1) / 4) * 100}%`;
  return (
    <div className={`prep-ligne m-${mesure}${echelon !== null && echelon >= CIBLE ? ' atteint' : ''}`}>
      <span className="prep-ligne-id mono faint">{ref.id.slice(5)}</span>
      <span className="prep-ligne-nom">{ref.court}</span>
      <span className="prep-barre" role="img" aria-label={echelon === null ? 'pas encore mesuré' : `échelon ${fr1(echelon)} sur 5`}>
        {echelon !== null && <span className="prep-barre-v" style={{ width: pc(echelon) }} />}
        <span className="prep-barre-c" style={{ left: pc(CIBLE) }} />
        {echelonAvant !== null && <span className="prep-barre-a" style={{ left: pc(echelonAvant) }} />}
      </span>
      <span className="prep-ligne-v mono">{echelon === null ? '—' : <Readout valeur={echelon} format={fr1} />}</span>
      <Delta jauge={jauge} />
      {action ? (
        <button type="button" className={`prep-act press t-${action.type}`} onClick={onLancer}>
          {action.type === 'calibrer' ? 'Calibrer · 1 min' : `${action.libelle} · ${action.minutes} min`}
        </button>
      ) : (
        <span className="prep-ok cap">{echelon === null ? '' : 'À jour'}</span>
      )}
      {onPourquoi && echelon !== null && (
        <button type="button" className="prep-pq press" onClick={onPourquoi} aria-label={`Pourquoi ce niveau en ${ref.court} ?`}>
          ?
        </button>
      )}
    </div>
  );
}
