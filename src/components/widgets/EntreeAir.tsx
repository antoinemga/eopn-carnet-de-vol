// Widget « entree-air-mach » (leçon du Hangar sur la souris) : coupe schématique d'une entrée d'air à demi-cône.
// L'onde oblique part de la pointe de la souris ; l'entrée travaille au mieux quand l'onde touche la lèvre.
// Schéma qualitatif : angle d'onde calculé comme sur un dièdre plan (relation θ-β-M), sans chiffre d'avion.

import { useState } from 'react';
import { angleChoc } from '../../gen/choc';
import './widgets.css';

const THETA = 10; // demi-angle schématique de la souris (degrés)
const AXE = 210; // ordonnée de l'axe de l'entrée
const H = 92; // hauteur de la lèvre au-dessus de l'axe
const XL = 430; // abscisse de la lèvre
const LONG = 150; // longueur de la partie conique

export function EntreeAir({ machMin = 0.8, machMax = 2.2, seuilReglage = 1.5 }: { machMin?: number; machMax?: number; seuilReglage?: number }) {
  const [M, setM] = useState(machMin);
  const [mobile, setMobile] = useState(false);
  const betaRef = angleChoc(seuilReglage, THETA) ?? 60;
  const xFixe = XL - H / Math.tan((betaRef * Math.PI) / 180); // souris fixe : réglée pour le Mach de référence
  const [xMobile, setXMobile] = useState(xFixe);
  const xT = mobile ? xMobile : xFixe;
  const beta = angleChoc(M, THETA);
  const xImpact = beta ? xT + H / Math.tan((beta * Math.PI) / 180) : null;
  const tol = 9;

  let etat: { bon: boolean; titre: string; texte: string };
  if (M < 1) etat = { bon: true, titre: 'Subsonique', texte: 'Pas d’onde de choc : l’air ralentit en douceur dans le conduit.' };
  else if (!beta) etat = { bon: false, titre: 'Onde détachée', texte: 'Juste au-dessus de Mach 1, l’onde se détache et se courbe devant la souris : de l’air déborde autour de l’entrée.' };
  else if (Math.abs(xImpact! - XL) <= tol) etat = { bon: true, titre: 'Onde sur la lèvre', texte: 'L’onde oblique touche le bord de l’entrée : tout l’air comprimé entre, sans débordement ni choc avalé.' };
  else if (xImpact! < XL) etat = { bon: false, titre: 'Onde devant la lèvre', texte: 'L’onde passe devant l’entrée : une partie de l’air comprimé déborde à l’extérieur.' };
  else etat = { bon: false, titre: 'Onde avalée', texte: 'L’onde frappe l’intérieur du conduit : les ondes réfléchies dégradent l’air envoyé au moteur.' };

  // Tracé de l'onde : droite oblique, ou arc détaché devant la pointe
  // Onde avalée : elle s'arrête sur la paroi intérieure du capot et s'y réfléchit (trait court, pointillé)
  const t = beta ? Math.tan((beta * Math.PI) / 180) : 0;
  const K = 8 / (640 - XL); // pente de la paroi intérieure du capot
  const avalee = !!beta && xImpact! > XL + tol;
  const xParoi = avalee ? Math.min((H + xT * t + K * XL) / (t + K), 636) : 0;
  const yParoi = AXE - (xParoi - xT) * t;
  const reflet = avalee && xParoi < 630 ? `M${xParoi} ${yParoi} L${Math.min(xParoi + 46 / t, 640)} ${yParoi + 46}` : '';
  const onde = beta
    ? avalee
      ? `M${xT} ${AXE} L${xParoi} ${yParoi}`
      : `M${xT} ${AXE} L${xT + 175 / t} ${AXE - 175}`
    : M >= 1
      ? `M${xT - 14} ${AXE} Q${xT - 10} ${AXE - 80} ${xT + 90} ${AXE - 175}`
      : '';
  const yCone = AXE - LONG * Math.tan((THETA * Math.PI) / 180);

  return (
    <div className="wg-essai wg-ea">
      <svg viewBox="0 0 640 230" className="wg-ea-svg" role="img" aria-label={`Entrée d’air à Mach ${M.toFixed(1)} : ${etat.titre}`}>
        <line x1="0" y1={AXE} x2="640" y2={AXE} className="ea-axe" />
        {/* lignes de courant amont */}
        {[40, 80, 120, 160].map((y) => (
          <line key={y} x1="10" y1={AXE - y} x2={Math.min(xT, 300) - 10} y2={AXE - y} className="ea-flux" />
        ))}
        {/* capot (lèvre et paroi du conduit) */}
        <path d={`M${XL} ${AXE - H} L640 ${AXE - H + 8} M${XL} ${AXE - H} L${XL + 30} ${AXE - H - 14} L640 ${AXE - H - 14}`} className="ea-capot" />
        {/* souris : cône puis corps central */}
        <path d={`M${xT} ${AXE} L${xT + LONG} ${yCone} L640 ${yCone + 6} L640 ${AXE} Z`} className="ea-souris" />
        {onde && <path d={onde} className={`ea-onde${etat.bon ? ' ok' : ''}`} />}
        {reflet && <path d={reflet} className="ea-onde reflet" />}
        {xImpact && (avalee ? <circle cx={xParoi} cy={yParoi} r="4" className="ea-impact" /> : <circle cx={Math.min(xImpact, 636)} cy={AXE - H} r="4" className={`ea-impact${etat.bon ? ' ok' : ''}`} />)}
        <circle cx={XL} cy={AXE - H} r="2.5" className="ea-levre" />
        <text x={XL + 8} y={AXE - H - 22} className="ea-lbl">LÈVRE</text>
        <text x={xT + 6} y={AXE + 16} className="ea-lbl">SOURIS</text>
        <text x="16" y="32" className="ea-mach">MACH {M.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</text>
      </svg>

      <div className="wg-ea-ctrl">
        <label className="wg-ea-l">
          <span className="mono muted">VITESSE</span>
          <input type="range" min={machMin} max={machMax} step={0.05} value={M} onChange={(e) => setM(Number(e.target.value))} aria-label="Nombre de Mach" />
        </label>
        <div className="chips" role="radiogroup" aria-label="Souris">
          <button type="button" role="radio" aria-checked={!mobile} className={`chip${!mobile ? ' on' : ''}`} onClick={() => setMobile(false)}>
            Souris fixe
          </button>
          <button type="button" role="radio" aria-checked={mobile} className={`chip${mobile ? ' on' : ''}`} onClick={() => setMobile(true)}>
            Souris mobile
          </button>
        </div>
        {mobile && (
          <label className="wg-ea-l">
            <span className="mono muted">POSITION DE LA SOURIS · RECULE-LA QUAND LE MACH MONTE</span>
            <input type="range" min={60} max={330} step={1} value={xMobile} onChange={(e) => setXMobile(Number(e.target.value))} aria-label="Position de la souris" />
          </label>
        )}
      </div>

      <div className={`wg-ea-etat${etat.bon ? ' ok' : ' bad'}`}>
        <span className="mono">EFFICACITÉ DE L’ENTRÉE · {etat.bon ? 'BONNE' : 'DÉGRADÉE'}</span>
        <b>{etat.titre}</b>
        <span>{etat.texte}</span>
      </div>
      <p className="source-line mono">
        SCHÉMA QUALITATIF : ANGLE D’ONDE CALCULÉ COMME SUR UN DIÈDRE PLAN (RELATION θ-β-M) ; AUTOUR D’UN VRAI DEMI-CÔNE L’ONDE EST UN PEU PLUS COUCHÉE. POSITIONS ET ANGLES NON CONFORMES À UN AVION RÉEL.
      </p>
    </div>
  );
}
