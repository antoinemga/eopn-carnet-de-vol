// Widget « commandes-helicoptere » (leçon du Hangar « Comment vole un hélicoptère ») :
// stationnaire simplifié, vu de côté (hauteur) et de dessus (position, cap), trois commandes.
// Modèle qualitatif sans unités réelles : hauteur en diamètres de rotor, aucun chiffre de performance.
// Couplage collectif → couple → lacet, effet de sol jusqu'à environ un diamètre (paramètres de la leçon).

import { useEffect, useRef, useState } from 'react';
import { imageUrl } from '../../content/registry';
import { Palonnier } from './Palonnier';
import './widgets.css';

interface Sim {
  h: number; // hauteur des patins, en diamètres de rotor
  vh: number;
  x: number; // position par rapport au repère (diamètres), x vers la droite (est), y vers le bas (sud) de la vue de dessus
  y: number;
  vx: number;
  vy: number;
  psi: number; // cap en degrés, 0 = haut de la vue de dessus
  r: number; // vitesse de lacet, degrés/s, positive = nez vers la droite
  coll: number; // collectif 0..1
  ped: number; // palonniers -1..1
  stable: number; // secondes de stationnaire tenu
  dur: boolean; // dernier poser trop dur
}

const COLL_PALIER = 0.6; // collectif qui équilibre le poids hors effet de sol (échelle arbitraire)
const D_PX = 95; // un diamètre de rotor dans la vue de côté (≈ envergure du rotor sur la photo)
const H_MAX = 2.1; // haut du schéma, en diamètres
const T_PX = 38; // un diamètre de rotor dans la vue de dessus

const initial = (): Sim => ({ h: 0, vh: 0, x: 0, y: 0, vx: 0, vy: 0, psi: 0, r: 0, coll: 0.4, ped: 0, stable: 0, dur: false });

export function Helico({
  couplageCollectifCouple = true,
  effetDeSol = true,
  hauteurEffetDeSolRotor = 1,
}: {
  couplageCollectifCouple?: boolean;
  effetDeSol?: boolean;
  hauteurEffetDeSolRotor?: number;
}) {
  const sim = useRef<Sim>(initial());
  const entree = useRef({ collDir: 0, cx: 0, cy: 0, pied: 0 as -1 | 0 | 1, clavier: { up: false, down: false, left: false, right: false } });
  const [, setFrame] = useState(0);
  const [etapes, setEtapes] = useState([false, false, false]);
  const etapesRef = useRef(etapes);
  etapesRef.current = etapes;
  const ge = (h: number) => (effetDeSol ? 0.14 * Math.max(0, 1 - h / hauteurEffetDeSolRotor) : 0);

  useEffect(() => {
    let last = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const s = sim.current;
      const e = entree.current;
      const k = e.clavier;
      // commandes
      s.coll = Math.max(0, Math.min(1, s.coll + e.collDir * 0.12 * dt));
      s.ped = Math.max(-1, Math.min(1, s.ped + e.pied * 0.9 * dt));
      const cx = k.left || k.right ? (k.right ? 1 : 0) - (k.left ? 1 : 0) : e.cx;
      const cy = k.up || k.down ? (k.down ? 1 : 0) - (k.up ? 1 : 0) : e.cy;
      // vertical : poussée du rotor (renforcée près du sol) contre le poids
      const T = (s.coll / COLL_PALIER) * (1 + ge(s.h));
      s.vh += ((T - 1) * 2.2 - 0.9 * s.vh) * dt;
      s.h += s.vh * dt;
      if (s.h > H_MAX) {
        s.h = H_MAX;
        s.vh = Math.min(0, s.vh);
      }
      const auSol = s.h <= 0;
      if (auSol) {
        if (s.vh < -0.6) s.dur = true;
        else if (s.vh < -0.02) s.dur = false;
        s.h = 0;
        s.vh = Math.max(0, s.vh);
      }
      // lacet : couple du rotor principal contre poussée du rotor anticouple (réglée aux palonniers)
      const couple = couplageCollectifCouple ? s.coll : COLL_PALIER;
      const anticouple = COLL_PALIER + 0.4 * s.ped;
      if (auSol) s.r = 0;
      else s.r += (220 * (anticouple - couple) - 1.5 * s.r) * dt;
      s.psi = (((s.psi + s.r * dt) % 360) + 360) % 360;
      // horizontal : le cyclique incline le disque, l'appareil part dans cette direction
      const a = (s.psi * Math.PI) / 180;
      const fx = Math.sin(a), fy = -Math.cos(a); // avant
      const rx = Math.cos(a), ry = Math.sin(a); // droite
      const ax = auSol ? 0 : 1.1 * (-cy * fx + cx * rx);
      const ay = auSol ? 0 : 1.1 * (-cy * fy + cx * ry);
      const frott = auSol ? 6 : 0.6;
      s.vx += (ax - frott * s.vx) * dt;
      s.vy += (ay - frott * s.vy) * dt;
      s.x = Math.max(-3.6, Math.min(3.6, s.x + s.vx * dt));
      s.y = Math.max(-3.6, Math.min(3.6, s.y + s.vy * dt));
      // stationnaire tenu ?
      const v = Math.hypot(s.vx, s.vy);
      const tenu = s.h > 0.25 && Math.abs(s.vh) < 0.06 && v < 0.12 && Math.abs(s.r) < 3 && Math.hypot(s.x, s.y) < 0.6;
      s.stable = tenu ? s.stable + dt : 0;
      const et = etapesRef.current;
      const cap = Math.min(s.psi, 360 - s.psi);
      if (!et[0] && s.stable > 2.5 && s.h < hauteurEffetDeSolRotor) setEtapes([true, et[1], et[2]]);
      else if (et[0] && !et[1] && s.stable > 2.5 && s.h > hauteurEffetDeSolRotor * 1.2 && cap < 10) setEtapes([true, true, et[2]]);
      else if (et[1] && !et[2] && auSol && !s.dur && Math.hypot(s.x, s.y) < 0.5) setEtapes([true, true, true]);
      setFrame((f) => (f + 1) % 1e6);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [couplageCollectifCouple, effetDeSol, hauteurEffetDeSolRotor]);

  // clavier : W / S collectif, flèches cyclique (Q / M dans Palonnier)
  useEffect(() => {
    const set = (key: string, v: boolean) => {
      const e = entree.current;
      const k = key.toLowerCase();
      if (k === 'w' || k === 'z') e.collDir = v ? 1 : e.collDir === 1 ? 0 : e.collDir;
      else if (k === 's') e.collDir = v ? -1 : e.collDir === -1 ? 0 : e.collDir;
      else if (key === 'ArrowUp') e.clavier.up = v;
      else if (key === 'ArrowDown') e.clavier.down = v;
      else if (key === 'ArrowLeft') e.clavier.left = v;
      else if (key === 'ArrowRight') e.clavier.right = v;
      else return false;
      return true;
    };
    const bas = (e: KeyboardEvent) => {
      if (set(e.key, true)) e.preventDefault();
    };
    const haut = (e: KeyboardEvent) => void set(e.key, false);
    window.addEventListener('keydown', bas);
    window.addEventListener('keyup', haut);
    return () => (window.removeEventListener('keydown', bas), window.removeEventListener('keyup', haut));
  }, []);

  const s = sim.current;
  const photo = imageUrl('hangar', 'assets/appareils/h225m-caracal.webp');
  const SOL = 262;
  const geY = SOL - hauteurEffetDeSolRotor * D_PX;
  const xCote = 240 + s.x * 52;
  const assiette = Math.max(-8, Math.min(8, (entree.current.cy || (entree.current.clavier.down ? 1 : entree.current.clavier.up ? -1 : 0)) * -6));
  const dansGE = effetDeSol && s.h < hauteurEffetDeSolRotor;
  const nez = s.r < -4 ? 'gauche' : s.r > 4 ? 'droite' : null;
  const conseil =
    s.dur
      ? 'Posé trop dur : réduis le collectif plus doucement en approchant du sol.'
      : s.h === 0 && s.coll < 0.5
        ? 'Au sol. Monte le collectif (W ou le curseur) jusqu’à ce que les patins quittent le sol.'
        : nez
          ? `Le nez part à ${nez}${couplageCollectifCouple ? ' : la puissance a changé, donc le couple aussi' : ''}. ${nez === 'gauche' ? 'Pied droit (M)' : 'Pied gauche (Q)'} pour l’arrêter.`
          : Math.abs(s.vh) > 0.1
            ? s.vh > 0
              ? 'Tu montes : relâche un peu de collectif pour te stabiliser.'
              : 'Tu descends : un peu plus de collectif.'
            : Math.hypot(s.vx, s.vy) > 0.15
              ? 'Tu dérives : contre au cyclique, dans le sens opposé, puis reviens au neutre.'
              : s.stable > 0
                ? `Stationnaire tenu · ${s.stable.toFixed(1).replace('.', ',')} s`
                : 'Ramène-toi au-dessus du repère.';

  return (
    <div className="wg-essai wg-heli">
      <div className="heli-vues">
        <svg viewBox="0 0 480 280" className="heli-cote" role="img" aria-label={`Vue de côté : hauteur ${s.h.toFixed(2)} diamètre de rotor`}>
          {effetDeSol && (
            <g>
              <rect x="0" y={geY} width="480" height={SOL - geY} className="heli-ge" />
              <line x1="0" y1={geY} x2="480" y2={geY} className="heli-ge-l" />
              <text x="10" y={geY - 8} className="ea-lbl">EFFET DE SOL · ≈ {String(hauteurEffetDeSolRotor).replace('.', ',')} DIAMÈTRE DE ROTOR</text>
            </g>
          )}
          <line x1="0" y1={SOL} x2="480" y2={SOL} className="heli-sol" />
          <path d={`M228 ${SOL} L252 ${SOL} M240 ${SOL - 6} L240 ${SOL + 6}`} className="heli-repere" />
          {photo && (
            <g transform={`translate(${xCote} ${SOL - s.h * D_PX}) rotate(${assiette})`}>
              <image href={photo} x={-65} y={-56} width={130} height={56} className="heli-photo" preserveAspectRatio="xMidYMax meet" />
            </g>
          )}
          <text x="470" y="22" textAnchor="end" className="ea-lbl">VUE DE CÔTÉ</text>
          <text x="470" y="40" textAnchor="end" className="heli-val">{s.h === 0 ? 'AU SOL' : s.h >= H_MAX ? 'HAUT DU SCHÉMA' : `${s.h.toFixed(2).replace('.', ',')} D`}</text>
        </svg>
        <svg viewBox="-150 -150 300 300" className="heli-dessus" role="img" aria-label={`Vue de dessus : cap ${Math.round(s.psi)} degrés`}>
          {[1, 2, 3].map((k) => (
            <circle key={k} r={k * T_PX} className="heli-cercle" />
          ))}
          <path d="M-8 0 L8 0 M0 -8 L0 8" className="heli-repere" />
          <g transform={`translate(${s.x * T_PX} ${s.y * T_PX}) rotate(${s.psi})`}>
            <circle r={T_PX / 2} className="heli-disque" />
            <path d={`M0 ${-T_PX / 2 - 6} L0 ${T_PX / 2 + 14}`} className="heli-axe" />
            <path d={`M-5 ${T_PX / 2 + 14} L5 ${T_PX / 2 + 14}`} className="heli-anticouple" />
            <path d={`M-5 ${-T_PX / 2 - 1} L0 ${-T_PX / 2 - 9} L5 ${-T_PX / 2 - 1}`} className="heli-nez" />
            {/* sens de rotation du rotor : horaire vu de dessus */}
            <path d={`M${T_PX / 2 - 3} -6 A ${T_PX / 2 - 3} ${T_PX / 2 - 3} 0 0 1 ${T_PX / 2 - 9} 10`} className="heli-rot" markerEnd="url(#heli-fleche)" />
          </g>
          <defs>
            <marker id="heli-fleche" viewBox="0 0 6 6" refX="3" refY="3" markerWidth="5" markerHeight="5" orient="auto">
              <path d="M0 0 L6 3 L0 6 Z" className="heli-fleche" />
            </marker>
          </defs>
          <text x="140" y="-134" textAnchor="end" className="ea-lbl">VUE DE DESSUS</text>
          <text x="140" y="-118" textAnchor="end" className="heli-val">CAP {String(Math.round(s.psi) % 360).padStart(3, '0')}°</text>
        </svg>
      </div>

      <div className={`heli-conseil${s.dur ? ' bad' : s.stable > 0 ? ' ok' : ''}`}>{conseil}</div>

      <div className="heli-cmd">
        <div className="heli-coll">
          <span className="mono muted">COLLECTIF · W / S</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.005}
            value={s.coll}
            onChange={(ev) => (sim.current.coll = Number(ev.target.value))}
            aria-label="Collectif"
            className="heli-coll-in"
          />
        </div>
        <Cyclique onMove={(x, y) => ((entree.current.cx = x), (entree.current.cy = y))} />
      </div>
      <Palonnier onPied={(p) => (entree.current.pied = p)} position={s.ped} />

      <ol className="heli-mission">
        {['Décolle et tiens le stationnaire sous un diamètre de rotor', 'Monte au-dessus d’un diamètre en gardant le cap 000°, puis stabilise', 'Repose-toi en douceur sur le repère'].map((t, i) => (
          <li key={i} className={etapes[i] ? 'fait' : i === etapes.findIndex((x) => !x) ? 'en-cours' : ''}>
            <span className="mono">{etapes[i] ? '✓' : String(i + 1).padStart(2, '0')}</span> {t}
          </li>
        ))}
      </ol>
      <div className="heli-bas">
        <button type="button" className="btn ghost small" onClick={() => ((sim.current = initial()), setEtapes([false, false, false]))}>
          Recommencer
        </button>
        <span className="mono muted">{dansGE ? 'DANS L’EFFET DE SOL : MOINS DE PUISSANCE NÉCESSAIRE' : s.h > 0 ? 'HORS EFFET DE SOL' : ''}</span>
      </div>
      <p className="source-line mono">
        MODÈLE QUALITATIF : HAUTEUR EN DIAMÈTRES DE ROTOR, AUCUN CHIFFRE DE PERFORMANCE. ROTOR TOURNANT DANS LE SENS HORAIRE VU DE DESSUS : LE FUSELAGE TEND À TOURNER EN SENS INVERSE. PHOTO : CARACAL, LAURENT ERRERA, CC BY-SA 2.0, WIKIMEDIA COMMONS.
      </p>
    </div>
  );
}

/** Cyclique : manche à ressort, on le tire dans la direction voulue (vue de dessus, haut = avant). */
function Cyclique({ onMove }: { onMove: (x: number, y: number) => void }) {
  const [p, setP] = useState({ x: 0, y: 0 });
  const ref = useRef<HTMLDivElement>(null);
  const move = (ev: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    const x = Math.max(-1, Math.min(1, ((ev.clientX - r.left) / r.width) * 2 - 1));
    const y = Math.max(-1, Math.min(1, ((ev.clientY - r.top) / r.height) * 2 - 1));
    setP({ x, y });
    onMove(x, y);
  };
  const lacher = () => (setP({ x: 0, y: 0 }), onMove(0, 0));
  return (
    <div className="heli-cyc">
      <span className="mono muted">CYCLIQUE · FLÈCHES</span>
      <div
        ref={ref}
        className="heli-cyc-zone"
        onPointerDown={(ev) => ((ev.target as HTMLElement).setPointerCapture(ev.pointerId), move(ev))}
        onPointerMove={(ev) => ev.buttons && move(ev)}
        onPointerUp={lacher}
        onPointerCancel={lacher}
        role="application"
        aria-label="Cyclique"
      >
        <span className="heli-cyc-croix" />
        <span className="heli-cyc-boule" style={{ left: `${50 + p.x * 40}%`, top: `${50 + p.y * 40}%` }} />
      </div>
    </div>
  );
}
