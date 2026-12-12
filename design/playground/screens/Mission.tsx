import { useEffect, useMemo, useRef, useState } from 'react';
import { BASES, CARTE, FRANCE_PATH, VOISINS_PATH, type BaseAerienne } from '../../../src/geo/carte-data';
import { KM_PAR_NM, distanceNm, lambert93, rose, routeVraie } from '../../../src/geo/nav';
import { ConfidencePicker, HoloPanel, HoloRange, SourceTag, Verdict, type Confiance, type Issue } from '../../stark/components';
import { signal } from '../../stark/feedback';
import { useReducedMotion } from '../../stark/motion';
import { Bilan, issueDe } from './Entrainement';

// Table de mission holographique : la carte de France (Lambert-93, 1 unité = 1 km) posée à plat
// dans l'espace, les bases dressées en colonnes de lumière. On trace une route, on lit la route vraie,
// la distance et le temps de vol ; en entraînement, on les estime avant de les voir.

const VB = { x: 20, y: 0, w: 1200, h: 1060 };
const pct = (b: { x: number; y: number }) => ({ left: `${((b.x - VB.x) / VB.w) * 100}%`, top: `${((b.y - VB.y) / VB.h) * 100}%` });
const parId = (id: string) => BASES.find((b) => b.id === id)!;
const COURT: Record<string, string> = {
  ba105: 'Évreux', ba107: 'Villacoublay', ba113: 'Saint-Dizier', ba116: 'Luxeuil', ba133: 'Nancy-Ochey', ba123: 'Orléans',
  ba702: 'Avord', ba705: 'Tours', ba709: 'Cognac', ba721: 'Rochefort', ba106: 'Bordeaux', ba120: 'Cazaux',
  ba118: 'Mont-de-Marsan', ba115: 'Orange', ba701: 'Salon-de-Provence', ba125: 'Istres', ba126: 'Solenzara',
};
const court = (b: BaseAerienne) => COURT[b.id] ?? b.nom;
const fmt3 = (d: number) => String(Math.round(d) % 360).padStart(3, '0');
const nf = (n: number) => n.toLocaleString('fr-FR');

/** Coordonnées carte (km, y vers le bas) d'un point géographique. */
function versCarte(lat: number, lon: number) {
  const p = lambert93({ lat, lon });
  return { x: (p.x - CARTE.x0) / 1000, y: (CARTE.y1 - p.y) / 1000 };
}

/**
 * Angle, sur la carte, d'une direction vraie donnée au départ d'une base.
 * Le haut de la carte (nord Lambert) n'est pas le nord vrai : l'écart (convergence des méridiens)
 * vaut environ 0,73 × (longitude − 3°), soit jusqu'à 4 à 5° en Corse.
 */
function angleCarte(b: BaseAerienne, vrai: number) {
  const d = 20 / 6371; // 20 km sur la sphère
  const la = (b.lat * Math.PI) / 180;
  const lo = (b.lon * Math.PI) / 180;
  const t = (vrai * Math.PI) / 180;
  const la2 = Math.asin(Math.sin(la) * Math.cos(d) + Math.cos(la) * Math.sin(d) * Math.cos(t));
  const lo2 = lo + Math.atan2(Math.sin(t) * Math.sin(d) * Math.cos(la), Math.cos(d) - Math.sin(la) * Math.sin(la2));
  const p0 = versCarte(b.lat, b.lon);
  const p1 = versCarte((la2 * 180) / Math.PI, (lo2 * 180) / Math.PI);
  return (Math.atan2(p1.x - p0.x, -(p1.y - p0.y)) * 180) / Math.PI;
}

type Mode = 'planifier' | 'estimer';

export function Mission() {
  const [mode, setMode] = useState<Mode>('planifier');
  const [vue, setVue] = useState({ tilt: 54, yaw: -10 });
  const [plat, setPlat] = useState(false);
  const [dep, setDep] = useState<string | null>('ba105');
  const [arr, setArr] = useState<string | null>('ba118');
  const [survol, setSurvol] = useState<string | null>(null);
  const [vitesse, setVitesse] = useState(360);
  const [visee, setVisee] = useState<number | null>(null); // cap visé en entraînement (degrés vrais)
  const [q, setQ] = useState<Q>(() => tirer(0));
  const [phase, setPhase] = useState<Phase>('reponse');
  const reduit = useReducedMotion();

  const stage = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const plot = useRef<SVGGElement>(null);
  const glisse = useRef<{ x: number; y: number; t: number; w: number; actif: boolean; id: number } | null>(null);

  // En entraînement, on regarde la route seulement après la réponse.
  const A = mode === 'planifier' ? (dep ? parId(dep) : null) : parId(q.dep);
  const B = mode === 'planifier' ? (arr ? parId(arr) : null) : parId(q.arr);
  const montrerRoute = mode === 'planifier' ? !!(A && B) : q.type === 'temps' || phase === 'verdict';
  const vise = mode === 'estimer' && q.type === 'route' && phase === 'reponse';
  const aplat = plat || vise;

  const nav = useMemo(() => {
    if (!A || !B) return null;
    const nm = distanceNm(A, B);
    // Retour = route vraie initiale de B vers A, pas route + 180 : en orthodromie l'écart atteint 2 à 3° sur les longues routes.
    return { nm, km: nm * KM_PAR_NM, route: routeVraie(A, B), retour: routeVraie(B, A) };
  }, [A, B]);

  // Le plot radar parcourt la route en temps accéléré (1 minute de vol = 0,25 s).
  useEffect(() => {
    if (!nav || !A || !B || !montrerRoute || reduit) return;
    const v = mode === 'planifier' ? vitesse : q.vitesse;
    const duree = ((nav.nm / v) * 60 * 250) | 0;
    let raf = 0;
    const t0 = performance.now();
    const ang = Math.atan2(B.x - A.x, -(B.y - A.y));
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      const k = (((t - t0) % (duree + 900)) / duree);
      const f = Math.min(1, k);
      const x = A.x + (B.x - A.x) * f;
      const y = A.y + (B.y - A.y) * f;
      plot.current?.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${((ang * 180) / Math.PI).toFixed(1)})`);
      plot.current?.setAttribute('opacity', k > 1 ? '0' : '1');
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [nav, A, B, montrerRoute, vitesse, q.vitesse, mode, reduit]);

  const choisir = (id: string) => {
    if (mode !== 'planifier') return;
    signal('lock');
    if (!dep || (dep && arr)) {
      setDep(id);
      setArr(null);
    } else if (id !== dep) setArr(id);
  };

  // Viser à la souris ou au doigt : la table est à plat, l'angle se lit dans le repère SVG.
  const viser = (e: React.PointerEvent) => {
    if (!vise || !A) return;
    const m = svg.current!.getScreenCTM();
    if (!m) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    const ag = (Math.atan2(p.x - A.x, -(p.y - A.y)) * 180) / Math.PI;
    // angle carte → angle vrai : on retire l'écart local entre nord carte et nord vrai
    const ecartNord = angleCarte(A, 0);
    const v = (Math.round(ag - ecartNord) + 720) % 360;
    setVisee(v);
  };

  const tilt = aplat ? 0 : vue.tilt;
  const yaw = aplat ? 0 : vue.yaw;

  return (
    <div className="mission">
      <section
        ref={stage}
        className={`mtable-stage${aplat ? ' flat' : ''}${vise ? ' aim' : ''}`}
        onPointerDown={(e) => {
          if (vise) {
            e.currentTarget.setPointerCapture(e.pointerId);
            viser(e);
            return;
          }
          glisse.current = { x: e.clientX, y: e.clientY, t: vue.tilt, w: vue.yaw, actif: false, id: e.pointerId };
        }}
        onPointerMove={(e) => {
          if (vise) {
            if (e.buttons || e.pointerType === 'mouse') viser(e);
            return;
          }
          const g = glisse.current;
          if (!g || aplat) return;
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
          <span>{aplat ? 'VUE DE DESSUS' : `INCL. ${Math.round(tilt)}° · ROT. ${Math.round(yaw)}°`}</span>
        </div>
        <div className="mtable-persp">
          <div className="mtable" style={{ transform: `rotateX(${tilt}deg) rotateZ(${yaw}deg)` }}>
            <svg ref={svg} viewBox={`${VB.x} ${VB.y} ${VB.w} ${VB.h}`} className="mtable-svg" role="img" aria-label="Carte de France des bases aériennes">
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
              {/* Échelle : 100 NM = 185,2 km */}
              <g className="m-echelle" transform={`translate(${VB.x + 50} ${VB.h - 50})`}>
                <path d={`M0 -6 V0 H${100 * KM_PAR_NM} V-6 M${50 * KM_PAR_NM} 0 V-4`} />
                <text x={0} y={-14}>0</text>
                <text x={100 * KM_PAR_NM} y={-14} textAnchor="end">
                  100 NM
                </text>
              </g>

              {/* Route et repères tous les 50 NM */}
              {A && B && montrerRoute && nav && (
                <g key={`${A.id}-${B.id}-${phase}`} className="m-route">
                  <line x1={A.x} y1={A.y} x2={B.x} y2={B.y} className="tracer" style={{ ['--len' as string]: Math.hypot(B.x - A.x, B.y - A.y).toFixed(0) }} />
                  {Array.from({ length: Math.floor(nav.nm / 50) }, (_, k) => {
                    const f = ((k + 1) * 50) / nav.nm;
                    const x = A.x + (B.x - A.x) * f;
                    const y = A.y + (B.y - A.y) * f;
                    const a = Math.atan2(B.y - A.y, B.x - A.x);
                    return <line key={k} className="m-tick" x1={x - 7 * Math.sin(a)} y1={y + 7 * Math.cos(a)} x2={x + 7 * Math.sin(a)} y2={y - 7 * Math.cos(a)} />;
                  })}
                  <g ref={plot} className="m-plot" opacity="0">
                    <path d="M0 -9 L9 0 L0 9 L-9 0 Z" />
                    <line x1="0" y1="-9" x2="0" y2="-34" />
                  </g>
                </g>
              )}

              {/* Rose de visée, orientée sur le nord vrai du départ */}
              {A && mode === 'estimer' && q.type === 'route' && (
                <g className={`m-rose${vise ? ' on' : ''}`} transform={`translate(${A.x} ${A.y}) rotate(${angleCarte(A, 0).toFixed(2)})`}>
                  <circle r="96" />
                  {Array.from({ length: 36 }, (_, k) => (
                    <line key={k} x1="0" y1={k % 9 === 0 ? -80 : -88} x2="0" y2="-96" transform={`rotate(${k * 10})`} />
                  ))}
                  {(['N', 'E', 'S', 'O'] as const).map((l, k) => (
                    <text key={l} x={[0, 114, 0, -114][k]} y={[-106, 7, 122, 7][k]} textAnchor="middle">
                      {l}
                    </text>
                  ))}
                  {visee !== null && (
                    <g transform={`rotate(${visee})`} className="m-visee">
                      <line x1="0" y1="0" x2="0" y2="-1400" />
                      <path d="M0 -96 L-7 -80 L7 -80 Z" />
                    </g>
                  )}
                </g>
              )}

              {/* Bases */}
              {BASES.map((b) => {
                const role = A?.id === b.id ? 'dep' : B?.id === b.id ? 'arr' : '';
                return (
                  <g
                    key={b.id}
                    className={`m-base ${role}${mode === 'planifier' ? ' pick' : ''}`}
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

            {/* Colonnes de lumière : dressées perpendiculairement à la table */}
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
          <button type="button" className="theme-toggle" aria-pressed={aplat} disabled={vise} onClick={() => (setPlat((p) => !p), signal('projeter'))}>
            {aplat ? 'Vue 3D' : 'Vue de dessus'}
          </button>
          <span className="mono faint mtable-tip">{vise ? 'Vise : touche la carte dans la direction de l’arrivée' : 'Glisse pour tourner la table'}</span>
        </div>
      </section>

      <aside className="mission-side">
        <div className="seg mini" role="tablist" aria-label="Mode">
          {(
            [
              ['planifier', 'Planifier'],
              ['estimer', 'S’entraîner'],
            ] as const
          ).map(([m, l]) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              className={mode === m ? 'on' : ''}
              onClick={() => {
                setMode(m);
                setVisee(null);
                signal('projeter');
              }}
            >
              {l}
            </button>
          ))}
        </div>
        {mode === 'planifier' ? (
          <Planifier A={A} B={B} nav={nav} vitesse={vitesse} setVitesse={setVitesse} />
        ) : (
          <Estimer q={q} setQ={setQ} phase={phase} setPhase={setPhase} visee={visee} setVisee={setVisee} />
        )}
      </aside>
    </div>
  );
}

/* ---------- Planifier ---------- */
function Planifier({ A, B, nav, vitesse, setVitesse }: { A: BaseAerienne | null; B: BaseAerienne | null; nav: { nm: number; km: number; route: number; retour: number } | null; vitesse: number; setVitesse: (v: number) => void }) {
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
          <span className="cap faint">Route vraie</span>
          <span className="mono mdata-v">{fmt3(nav.route)}°</span>
          <span className="small muted">vers {rose(nav.route).replace(/^(au |à l'|à la )/, '')} · retour {fmt3(nav.retour)}°</span>
        </div>
        <div>
          <span className="cap faint">Distance</span>
          <span className="mono mdata-v">{Math.round(nav.nm)} NM</span>
          <span className="small muted">{nf(Math.round(nav.km))} km · un trait tous les 50 NM</span>
        </div>
        <div>
          <span className="cap faint">Temps de vol</span>
          <span className="mono mdata-v">
            {Math.floor(min / 60) > 0 ? `${Math.floor(min / 60)} h ${String(Math.round(min % 60)).padStart(2, '0')}` : `${Math.round(min)} min`}
          </span>
          <span className="small muted">sans vent, à vitesse constante</span>
        </div>
      </div>
      <HoloRange id="m-v" label="Vitesse sol" min={180} max={540} step={60} value={vitesse} onChange={setVitesse} format={(v) => `${v} kt`} marks={[180, 360, 540]} />
      <p className="mrule">
        <b className="mono">{vitesse} kt = {parMin} NM par minute.</b> Le calcul de tête : {Math.round(nav.nm)} ÷ {parMin} ≈ {Math.round(min)} min. Divise la vitesse par 60, puis la distance par ce nombre.
      </p>
      <p className="small muted">
        Route vraie = angle avec le nord géographique. Le pilote affiche ensuite un cap : la route corrigée du vent (dérive) et de la déclinaison magnétique, qui varie selon le lieu et l’année.
      </p>
      <SourceTag statut="calcule" methode="orthodromie sur la sphère depuis les coordonnées des terrains ; écart < 0,5 % avec l’ellipsoïde en France" />
    </HoloPanel>
  );
}

/* ---------- S'entraîner : route, distance, temps ---------- */
type Phase = 'reponse' | 'verdict';
interface Q {
  k: number;
  type: 'route' | 'distance' | 'temps';
  dep: string;
  arr: string;
  vitesse: number;
}
const N_Q = 6;
const TYPES: Q['type'][] = ['route', 'distance', 'temps'];
function tirer(k: number): Q {
  for (;;) {
    const a = BASES[Math.floor(Math.random() * BASES.length)];
    const b = BASES[Math.floor(Math.random() * BASES.length)];
    if (a.id === b.id) continue;
    const d = distanceNm(a, b);
    if (d < 90 || d > 520) continue;
    return { k, type: TYPES[k % 3], dep: a.id, arr: b.id, vitesse: [240, 300, 360, 420, 480][Math.floor(Math.random() * 5)] };
  }
}

function Estimer({ q, setQ, phase, setPhase, visee, setVisee }: { q: Q; setQ: (q: Q) => void; phase: Phase; setPhase: (p: Phase) => void; visee: number | null; setVisee: (v: number | null) => void }) {
  const A = parId(q.dep);
  const B = parId(q.arr);
  const nm = distanceNm(A, B);
  const route = routeVraie(A, B);
  const dArr = Math.round(nm / 5) * 5; // distance donnée, arrondie, pour le calcul de temps
  const parMin = q.vitesse / 60;
  const tVrai = dArr / parMin;
  const [val, setVal] = useState<number>(q.type === 'distance' ? 200 : 30);
  const [conf, setConf] = useState<Confiance | null>(null);
  const [res, setRes] = useState<{ issue: Issue; conf: Confiance }[]>([]);
  const [fini, setFini] = useState(false);

  const reponse = q.type === 'route' ? visee : val;
  const ecartBrut = reponse === null ? 0 : q.type === 'route' ? Math.abs((((reponse - route) % 360) + 540) % 360 - 180) : Math.abs(reponse - (q.type === 'distance' ? nm : tVrai));
  const tol = q.type === 'route' ? 10 : q.type === 'distance' ? Math.max(15, nm * 0.12) : 2;
  const issue = issueDe(ecartBrut, tol);
  const ecartNord = angleCarte(A, 0);

  const suivant = () => {
    if (q.k + 1 >= N_Q) {
      setFini(true);
      return;
    }
    const n = tirer(q.k + 1);
    setQ(n);
    setVal(n.type === 'distance' ? 200 : 30);
    setConf(null);
    setVisee(null);
    setPhase('reponse');
  };

  if (fini)
    return (
      <Bilan
        res={res}
        titre="Table de mission : 6 estimations"
        rejouer={() => {
          setRes([]);
          setFini(false);
          const n = tirer(0);
          setQ(n);
          setConf(null);
          setVisee(null);
          setPhase('reponse');
        }}
      />
    );

  const titre =
    q.type === 'route'
      ? `Quelle route vraie de ${court(A)} vers ${court(B)} ?`
      : q.type === 'distance'
        ? `Quelle distance entre ${court(A)} et ${court(B)} ?`
        : `À ${q.vitesse} kt, combien de minutes pour ${dArr} NM ?`;

  return (
    <HoloPanel kicker={`Estimation ${q.k + 1} / ${N_Q} · ${q.type}`} title={titre} from="right" playKey={q.k}>
      {q.type === 'route' && (
        <>
          <p className="muted small">La table passe à plat. Vise la base d’arrivée depuis la rose : le nord de la rose est le nord vrai.</p>
          <HoloRange id="m-r" label="Route" min={0} max={359} step={1} value={visee ?? 0} onChange={(v) => setVisee(v)} format={(v) => `${fmt3(v)}°`} marks={[0, 90, 180, 270]} disabled={phase === 'verdict'} />
        </>
      )}
      {q.type === 'distance' && (
        <>
          <p className="muted small">Sers-toi de l’échelle de 100 NM en bas à gauche. Pas de route tracée avant ta réponse : estime à vue.</p>
          <HoloRange id="m-d" label="Distance" min={20} max={600} step={5} value={val} onChange={setVal} format={(v) => `${v} NM`} marks={[100, 300, 500]} disabled={phase === 'verdict'} />
        </>
      )}
      {q.type === 'temps' && (
        <>
          <p className="muted small">Calcul de tête, sans vent. {court(A)} → {court(B)}.</p>
          <HoloRange id="m-t" label="Temps" min={5} max={150} step={1} value={val} onChange={setVal} format={(v) => `${v} min`} marks={[30, 60, 90, 120]} disabled={phase === 'verdict'} />
        </>
      )}

      {phase === 'reponse' && reponse !== null && (
        <ConfidencePicker
          value={conf}
          onChange={(c) => {
            setConf(c);
            setRes((r) => [...r, { issue, conf: c }]);
            setPhase('verdict');
            signal(issue === 'juste' ? 'juste' : issue === 'proche' ? 'lock' : 'faux');
          }}
        />
      )}
      {phase === 'verdict' && (
        <Verdict
          issue={issue}
          playKey={q.k}
          attendu={q.type === 'route' ? `${fmt3(route)}°` : q.type === 'distance' ? `${Math.round(nm)} NM` : `${nf(Math.round(tVrai * 10) / 10)} min`}
          ecart={`Ta réponse : ${q.type === 'route' ? fmt3(reponse ?? 0) + '°' : q.type === 'distance' ? reponse + ' NM' : reponse + ' min'} · écart ${Math.round(ecartBrut)}${q.type === 'route' ? '°' : q.type === 'distance' ? ' NM' : ' min'} · tolérance ${Math.round(tol)}${q.type === 'route' ? '°' : q.type === 'distance' ? ' NM' : ' min'}`}
          pourquoi={
            q.type === 'route'
              ? `Route vraie initiale, vers ${rose(route).replace(/^(au |à l'|à la )/, '')}. ${Math.abs(ecartNord) >= 1 ? `Ici, le nord vrai penche de ${Math.abs(ecartNord).toFixed(1).replace('.', ',')}° vers ${ecartNord < 0 ? 'la gauche' : 'la droite'} du haut de la carte (projection Lambert-93) : la rose en tient compte.` : 'Ici, le haut de la carte et le nord vrai sont presque confondus.'}`
              : q.type === 'distance'
                ? `Soit ${(nm / 100).toFixed(1).replace('.', ',')} fois l’échelle de 100 NM, ou ${nf(Math.round(nm * KM_PAR_NM))} km. Un trait sur la route tous les 50 NM.`
                : `${q.vitesse} kt = ${parMin} NM par minute ; ${dArr} ÷ ${parMin} = ${nf(Math.round(tVrai * 10) / 10)} min.`
          }
          source={<SourceTag statut="calcule" methode="orthodromie sur la sphère ; tolérances : 10° en route, 12 % en distance, 2 min en temps" />}
          actions={
            <button type="button" className="btn" onClick={suivant}>
              {q.k + 1 < N_Q ? 'Estimation suivante' : 'Débriefing'}
            </button>
          }
        />
      )}
    </HoloPanel>
  );
}
