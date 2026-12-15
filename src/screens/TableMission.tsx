// Table de mission 3D (planche Carte, mode Découvrir) : reprise du terrain d'essai du fil Design (playground/screens/Mission.tsx).
// La carte de France (Lambert-93, 1 unité = 1 km) posée à plat dans l'espace, les bases dressées en colonnes de lumière.
// On trace une route entre deux bases : route vraie, distance, temps de vol, méthode de tête.
// L'entraînement chiffré (route, distance, temps) reste celui de la planche Carte, journalisé.

import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { HoloPanel, HoloRange, SourceTag } from '../../design/stark/components';
import { signal } from '../../design/stark/feedback';
import { useReducedMotion } from '../../design/stark/motion';
import { BASES, CARTE, FRANCE_PATH, VOISINS_PATH, type BaseAerienne } from '../geo/carte-data';
import { KM_PAR_NM, distanceNm, rose, routeVraie } from '../geo/nav';
import { Grandeur } from '../components/Grandeur';
import './tablemission.css';

const VB = { x: 20, y: 0, w: 1200, h: 1060 };
const pct = (b: { x: number; y: number }) => ({ left: `${((b.x - VB.x) / VB.w) * 100}%`, top: `${((b.y - VB.y) / VB.h) * 100}%` });
const parId = (id: string) => BASES.find((b) => b.id === id)!;
const COURT: Record<string, string> = {
  ba105: 'Évreux', ba107: 'Villacoublay', ba113: 'Saint-Dizier', ba116: 'Luxeuil', ba133: 'Nancy-Ochey', ba123: 'Orléans',
  ba702: 'Avord', ba705: 'Tours', ba709: 'Cognac', ba721: 'Rochefort', ba106: 'Bordeaux', ba120: 'Cazaux',
  ba118: 'Mont-de-Marsan', ba115: 'Orange', ba701: 'Salon-de-Provence', ba125: 'Istres', ba126: 'Solenzara',
};
const court = (b: BaseAerienne) => COURT[b.id] ?? b.nom;
const fmt3 = (d: number) => String(((Math.round(d) % 360) + 360) % 360).padStart(3, '0');
const nf = (n: number) => n.toLocaleString('fr-FR');

export function TableMission() {
  const [vue, setVue] = useState({ tilt: 54, yaw: -10 });
  const [plat, setPlat] = useState(false);
  const [dep, setDep] = useState<string | null>('ba105');
  const [arr, setArr] = useState<string | null>('ba118');
  const [survol, setSurvol] = useState<string | null>(null);
  const [vitesse, setVitesse] = useState(360);
  const reduit = useReducedMotion();
  const plot = useRef<SVGGElement>(null);
  const glisse = useRef<{ x: number; y: number; t: number; w: number; actif: boolean; id: number } | null>(null);

  const A = dep && BASES.some((b) => b.id === dep) ? parId(dep) : null;
  const B = arr && BASES.some((b) => b.id === arr) ? parId(arr) : null;

  const nav = useMemo(() => {
    if (!A || !B) return null;
    const nm = distanceNm(A, B);
    return { nm, km: nm * KM_PAR_NM, route: routeVraie(A, B), retour: routeVraie(B, A) };
  }, [A, B]);

  // Le plot radar parcourt la route en temps accéléré (1 minute de vol = 0,25 s).
  useEffect(() => {
    if (!nav || !A || !B || reduit) return;
    const duree = ((nav.nm / vitesse) * 60 * 250) | 0;
    let raf = 0;
    const t0 = performance.now();
    const ang = Math.atan2(B.x - A.x, -(B.y - A.y));
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      const k = ((t - t0) % (duree + 900)) / duree;
      const f = Math.min(1, k);
      const x = A.x + (B.x - A.x) * f;
      const y = A.y + (B.y - A.y) * f;
      plot.current?.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${((ang * 180) / Math.PI).toFixed(1)})`);
      plot.current?.setAttribute('opacity', k > 1 ? '0' : '1');
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [nav, A, B, vitesse, reduit]);

  const choisir = (id: string) => {
    signal('lock');
    if (!dep || (dep && arr)) {
      setDep(id);
      setArr(null);
    } else if (id !== dep) setArr(id);
  };

  const tilt = plat ? 0 : vue.tilt;
  const yaw = plat ? 0 : vue.yaw;

  return (
    <div className="tm">
      <section
        className={`mtable-stage${plat ? ' flat' : ''}`}
        onPointerDown={(e: PointerEvent<HTMLElement>) => {
          glisse.current = { x: e.clientX, y: e.clientY, t: vue.tilt, w: vue.yaw, actif: false, id: e.pointerId };
        }}
        onPointerMove={(e) => {
          const g = glisse.current;
          if (!g || plat) return;
          const dx = e.clientX - g.x;
          const dy = e.clientY - g.y;
          if (!g.actif && Math.hypot(dx, dy) > 5) {
            g.actif = true;
            e.currentTarget.setPointerCapture(g.id);
          }
          if (g.actif) setVue({ yaw: Math.max(-40, Math.min(40, g.w + dx * 0.25)), tilt: Math.max(18, Math.min(64, g.t - dy * 0.25)) });
        }}
        onPointerUp={() => (glisse.current = null)}
        onPointerCancel={() => (glisse.current = null)}
      >
        <div className="mtable-hud mono" aria-hidden="true">
          <span>TABLE DE MISSION · LAMBERT-93</span>
          <span>{plat ? 'VUE DE DESSUS' : `INCL. ${Math.round(tilt)}° · ROT. ${Math.round(yaw)}°`}</span>
        </div>
        <div className="mtable-persp">
          <div className="mtable" style={{ transform: `rotateX(${tilt}deg) rotateZ(${yaw}deg)` }}>
            <svg viewBox={`${VB.x} ${VB.y} ${VB.w} ${VB.h}`} className="mtable-svg" role="img" aria-label="Carte de France des bases aériennes">
              <defs>
                <pattern id="mgrid" width="100" height="100" patternUnits="userSpaceOnUse" x={-CARTE.x0 / 1000} y="40">
                  <path d="M100 0 H0 V100" className="mgrid-l" />
                </pattern>
                <clipPath id="mclip">
                  <rect x={VB.x} y={VB.y} width={VB.w} height={VB.h} />
                </clipPath>
              </defs>
              <g clipPath="url(#mclip)">
                <rect x={VB.x} y={VB.y} width={VB.w} height={VB.h} fill="url(#mgrid)" />
                <path d={VOISINS_PATH} className="m-voisins" />
                <path d={FRANCE_PATH} className="m-france" />
              </g>
              <rect x={VB.x + 1} y={VB.y + 1} width={VB.w - 2} height={VB.h - 2} className="m-cadre" />
              <g className="m-echelle" transform={`translate(${VB.x + 50} ${VB.h - 50})`}>
                <path d={`M0 -6 V0 H${100 * KM_PAR_NM} V-6 M${50 * KM_PAR_NM} 0 V-4`} />
                <text x={0} y={-14}>
                  0
                </text>
                <text x={100 * KM_PAR_NM} y={-14} textAnchor="end">
                  100 NM
                </text>
              </g>
              {A && B && nav && (
                <g key={`${A.id}-${B.id}`} className="m-route">
                  <line x1={A.x} y1={A.y} x2={B.x} y2={B.y} className="tracer" style={{ ['--len' as string]: Math.hypot(B.x - A.x, B.y - A.y).toFixed(0) }} />
                  {Array.from({ length: Math.floor(nav.nm / 50) }, (_, k) => {
                    const f = ((k + 1) * 50) / nav.nm;
                    const x = A.x + (B.x - A.x) * f;
                    const y = A.y + (B.y - A.y) * f;
                    const a = Math.atan2(B.y - A.y, B.x - A.x);
                    return <line key={k} className="m-tick" x1={x - 7 * Math.sin(a)} y1={y + 7 * Math.cos(a)} x2={x + 7 * Math.sin(a)} y2={y - 7 * Math.cos(a)} />;
                  })}
                  {/* plot radar : un losange et son vecteur, pas une silhouette d'avion */}
                  <g ref={plot} className="m-plot" opacity="0">
                    <path d="M0 -9 L9 0 L0 9 L-9 0 Z" />
                    <line x1="0" y1="-9" x2="0" y2="-34" />
                  </g>
                </g>
              )}
              {BASES.map((b) => {
                const role = A?.id === b.id ? 'dep' : B?.id === b.id ? 'arr' : '';
                return (
                  <g
                    key={b.id}
                    className={`m-base pick ${role}`}
                    onClick={() => choisir(b.id)}
                    onPointerEnter={() => setSurvol(b.id)}
                    onPointerLeave={() => setSurvol((s) => (s === b.id ? null : s))}
                  >
                    <circle cx={b.x} cy={b.y} r="20" className="m-hit" />
                    <circle cx={b.x} cy={b.y} r="5.5" className="m-dot" />
                    <text x={b.x + 10} y={b.y + 4}>
                      {b.num}
                    </text>
                  </g>
                );
              })}
            </svg>
            {BASES.map((b) => {
              const role = A?.id === b.id ? 'dep' : B?.id === b.id ? 'arr' : survol === b.id ? 'hov' : '';
              return (
                <div key={b.id} className={`pillar ${role}`} style={pct(b)}>
                  <div className="pillar-up" style={{ ['--yaw' as string]: `${yaw}deg` }}>
                    <span className="pillar-beam" />
                    {role && (
                      <span className="pillar-tag mono">
                        {role === 'dep' ? 'DÉP ' : role === 'arr' ? 'ARR ' : ''}BA {b.num}
                        <b>{court(b)}</b>
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        <div className="mtable-tools">
          <button type="button" className="btn ghost small" aria-pressed={plat} onClick={() => (setPlat((p) => !p), signal('projeter'))}>
            {plat ? 'Vue 3D' : 'Vue de dessus'}
          </button>
          <span className="mono faint mtable-tip">Glisse pour tourner la table · touche deux bases</span>
        </div>
      </section>

      <aside className="tm-side">
        <Planifier A={A} B={B} nav={nav} vitesse={vitesse} setVitesse={setVitesse} />
      </aside>
    </div>
  );
}

function Planifier({
  A,
  B,
  nav,
  vitesse,
  setVitesse,
}: {
  A: BaseAerienne | null;
  B: BaseAerienne | null;
  nav: { nm: number; km: number; route: number; retour: number } | null;
  vitesse: number;
  setVitesse: (v: number) => void;
}) {
  if (!A || !B || !nav)
    return (
      <HoloPanel kicker="Planifier" title={A ? `Départ ${court(A)}. Choisis l’arrivée.` : 'Choisis la base de départ.'} from="right">
        <p className="muted">Touche une base sur la table. La deuxième devient l’arrivée ; une troisième relance une route.</p>
      </HoloPanel>
    );
  const parMin = vitesse / 60;
  const min = nav.nm / parMin;
  return (
    <HoloPanel kicker="Route tracée" title={`${court(A)} → ${court(B)}`} from="right" playKey={`${A.id}-${B.id}`}>
      <div className="mdata">
        <div>
          <span className="mono muted tm-cap">ROUTE VRAIE</span>
          <span className="mono mdata-v">{fmt3(nav.route)}°</span>
          <span className="tm-small muted">
            vers {rose(nav.route).replace(/^(au |à l'|à la )/, '')} · retour {fmt3(nav.retour)}°
          </span>
        </div>
        <div>
          <span className="mono muted tm-cap">DISTANCE</span>
          <span className="mono mdata-v">
            {Math.round(nav.nm)}{' '}
            <Grandeur v={Math.round(nav.nm)} u="NM" conv={false}>
              NM
            </Grandeur>
          </span>
          <span className="tm-small muted">{nf(Math.round(nav.km))} km · un trait tous les 50 NM</span>
        </div>
        <div>
          <span className="mono muted tm-cap">TEMPS DE VOL</span>
          <span className="mono mdata-v">{Math.floor(min / 60) > 0 ? `${Math.floor(min / 60)} h ${String(Math.round(min % 60)).padStart(2, '0')}` : `${Math.round(min)} min`}</span>
          <span className="tm-small muted">sans vent, à vitesse constante</span>
        </div>
      </div>
      <HoloRange id="m-v" label="Vitesse sol" min={180} max={540} step={60} value={vitesse} onChange={setVitesse} format={(v) => `${v} kt`} marks={[180, 360, 540]} />
      <p className="mrule">
        <b className="mono">
          <Grandeur v={vitesse} u="kt" /> = {parMin} NM par minute.
        </b>{' '}
        Le calcul de tête : {Math.round(nav.nm)} ÷ {parMin} ≈ {Math.round(min)} min. Divise la vitesse par 60, puis la distance par ce nombre.
      </p>
      <p className="tm-small muted">
        Route vraie = angle avec le nord géographique, au départ (la route du retour n’est pas exactement l’opposée : la ligne la plus courte sur la sphère change d’angle en chemin). Le pilote affiche
        ensuite un cap : la route corrigée du vent (dérive) et de la déclinaison magnétique, qui varie selon le lieu et l’année.
      </p>
      <SourceTag statut="calcule" methode="orthodromie sur la sphère depuis les coordonnées des terrains ; écart < 0,5 % avec l’ellipsoïde en France" />
    </HoloPanel>
  );
}
